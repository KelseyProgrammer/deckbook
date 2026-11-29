#!/usr/bin/env node
/**
 * browser-admin-listings-drive.mjs — the admin side of crew listings, with a REAL
 * admin session (SOW v2 Addendum 1). LOCAL stack only. Drives /admin/listings in
 * headless Chrome: take a listing down, see what the owner and the public see,
 * restore it; and exercises the admin take-down API route as an admin.
 *
 * Admin emails cannot self-register, so this signs up a throwaway account and then
 * sets its email to the first address in apps/web/.env.local's ADMIN_EMAILS for the
 * length of the run. It refuses to run if an account with that email already exists.
 *
 * Prereqs: colima + `docker compose up -d`, migrations applied, `PORT=3002 pnpm dev`
 * in apps/web (finished compiling), Google Chrome. Then:
 *   node --env-file=.env.local scripts/browser-admin-listings-drive.mjs
 * Synthetic data only (G-1); everything it creates is removed afterwards.
 */
import { spawn } from "node:child_process";
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { createRequire } from "node:module";

const OUT = mkdtempSync(`${tmpdir()}/deckbook-admin-shots-`);
const BASE = "http://localhost:3002";
const PORT = 9338;
const requireDb = createRequire(new URL("../packages/db/package.json", import.meta.url));
const { PrismaClient } = requireDb("@prisma/client");
if (!/@(localhost|127\.0\.0\.1)[:/]/.test(process.env.POSTGRES_PRISMA_URL ?? "")) {
  console.error("refusing: database is not localhost");
  process.exit(2);
}
const webEnv = readFileSync(new URL("../apps/web/.env.local", import.meta.url), "utf8");
const adminEmail = (/^ADMIN_EMAILS=["']?([^"'\n,]+)/m.exec(webEnv)?.[1] ?? "").trim().toLowerCase();
if (!adminEmail) {
  console.error("refusing: no ADMIN_EMAILS in apps/web/.env.local");
  process.exit(2);
}

const prisma = new PrismaClient();
const results = [];
const check = (name, ok, detail = "") => {
  results.push(ok);
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** Poll until `probe` is truthy — a first-time server action compiles slowly in dev. */
const waitFor = async (probe, timeoutMs = 20000) => {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const value = await probe();
    if (value) return value;
    await sleep(400);
  }
  return null;
};
const run = Date.now().toString(36);
const NAME = `Avery Admintest${run}`;
const crewEmail = `e2e-admin-crew-${run}@example.com`;
const tempAdminEmail = `e2e-admin-ops-${run}@example.com`;
// Random per run: the account exists only for this run and is deleted at the end.
const password = `${crypto.randomUUID()}-Aa1`;

async function account(email, accountType) {
  let res = await fetch(`${BASE}/api/auth/sign-up/email`, {
    method: "POST", headers: { "content-type": "application/json", origin: BASE },
    body: JSON.stringify({ email, password, name: "E2E Admin drive (synthetic)", accountType, disclaimerAccepted: true }),
  });
  if (!res.ok) throw new Error(`sign-up ${res.status}`);
  res = await fetch(`${BASE}/api/auth/sign-in/email`, {
    method: "POST", headers: { "content-type": "application/json", origin: BASE },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) throw new Error(`sign-in ${res.status}`);
  const cookies = res.headers.getSetCookie().map((c) => c.split(";")[0]);
  const cookie = cookies.join("; ");
  const call = (method) => (path, body) =>
    fetch(`${BASE}${path}`, {
      method, headers: { "content-type": "application/json", cookie, origin: BASE },
      body: body === undefined ? undefined : JSON.stringify(body), redirect: "manual",
    });
  return { cookies, get: call("GET"), post: call("POST") };
}
const publicPage = async (path) => (await (await fetch(`${BASE}${path}`)).text()).replace(/<!-- -->/g, "");

let chrome;
let ws;
let nextId = 0;
const pending = new Map();
const send = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const id = ++nextId;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
const evaluate = async (expression) => {
  const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? "evaluate failed");
  return r.result.value;
};
const goto = async (path) => {
  await send("Page.navigate", { url: `${BASE}${path}` });
  await sleep(2500);
};
const shot = async (name) => {
  const r = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
  writeFileSync(`${OUT}/${name}.png`, Buffer.from(r.data, "base64"));
};
const setCookies = async (cookies) => {
  await send("Network.clearBrowserCookies");
  for (const c of cookies) {
    const [name, ...rest] = c.split("=");
    await send("Network.setCookie", { name, value: rest.join("="), url: BASE });
  }
};
const rowButton = (label) =>
  `[...document.querySelectorAll('tr')].find(tr => tr.textContent.includes(${JSON.stringify(NAME)}))?.querySelector('button')${label ? "" : ""}`;

let listingId = null;
let adminUserId = null;
try {
  if (await prisma.user.findUnique({ where: { email: adminEmail } })) {
    throw new Error("an account with the admin email already exists locally — remove it or run on a fresh database");
  }

  // a crew member with a published listing
  const crew = await account(crewEmail, "CREW");
  let r = await crew.post("/api/listing", { displayName: NAME, roles: ["MATE"], homePort: "Miami, FL", dayRateUsd: 400 });
  listingId = (await r.json()).listing?.id;
  await crew.post("/api/listing/publish", { published: true });
  check("setup: crew listing is on the directory", (await publicPage("/directory")).includes(NAME));

  // a real admin session: sign up, then become the allowlisted address
  const admin = await account(tempAdminEmail, "BOAT");
  adminUserId = (await prisma.user.findUnique({ where: { email: tempAdminEmail } })).id;

  r = await admin.get("/admin/listings");
  check("before promotion: /admin/listings is 404 for an ordinary account", r.status === 404, `status ${r.status}`);
  await prisma.user.update({ where: { id: adminUserId }, data: { email: adminEmail } });
  r = await admin.get("/admin/listings");
  check("allowlisted admin: /admin/listings opens", r.status === 200, `status ${r.status}`);
  r = await crew.get("/admin/listings");
  check("the crew member gets 404 on /admin/listings", r.status === 404, `status ${r.status}`);

  chrome = spawn("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", [
    "--headless=new", "--disable-gpu", "--hide-scrollbars", `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${mkdtempSync(`${tmpdir()}/deckbook-chrome-`)}`, "--window-size=1280,900", "about:blank",
  ], { stdio: "ignore" });
  let target;
  for (let i = 0; i < 40 && !target; i++) {
    try {
      target = (await (await fetch(`http://localhost:${PORT}/json`)).json()).find((t) => t.type === "page");
    } catch { await sleep(250); }
  }
  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res) => ws.addEventListener("open", res, { once: true }));
  ws.addEventListener("message", (ev) => {
    const msg = JSON.parse(ev.data);
    const p = pending.get(msg.id);
    if (!p) return;
    pending.delete(msg.id);
    msg.error ? p.reject(new Error(msg.error.message)) : p.resolve(msg.result);
  });
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Network.enable");

  // ---------- admin page ----------
  await setCookies(admin.cookies);
  await goto("/admin/listings");
  check("admin table lists the listing as on the board, with its owner", await evaluate(
    `(() => { const tr = [...document.querySelectorAll('tr')].find(t => t.textContent.includes(${JSON.stringify(NAME)})); return !!tr && tr.textContent.includes('On the board') && tr.textContent.includes(${JSON.stringify(crewEmail)}) && tr.querySelector('button').textContent.trim() === 'Take down'; })()`));
  check("admin table has no score, rank, rating or decline columns", await evaluate(
    `!/rank|score|rating|declin|response|bookings/i.test([...document.querySelectorAll('th')].map(t => t.textContent).join(' '))`));
  await shot("admin-1-on-board");

  await evaluate(`${rowButton()}.click()`);
  await waitFor(async () => (await prisma.crewListing.findUnique({ where: { id: listingId } })).unlistedByAdminAt);
  let row = await prisma.crewListing.findUnique({ where: { id: listingId } });
  check("Take down: stamped, and the owner's own publish choice is untouched", !!row.unlistedByAdminAt && row.published === true);
  await goto("/admin/listings");
  check("admin table now says taken down and offers Restore", await evaluate(
    `(() => { const tr = [...document.querySelectorAll('tr')].find(t => t.textContent.includes(${JSON.stringify(NAME)})); return /Taken down \\d{4}-\\d{2}-\\d{2}/.test(tr.textContent) && tr.querySelector('button').textContent.trim() === 'Restore'; })()`));
  await shot("admin-2-taken-down");

  // ---------- what the public and the owner see ----------
  check("taken down: off the directory, no public page", !(await publicPage("/directory")).includes(NAME) && (await fetch(`${BASE}/crew/${listingId}`)).status === 404);
  r = await crew.post("/api/listing/publish", { published: true });
  const afterPublish = await r.json();
  check("the owner publishing again does not undo the take-down", afterPublish.listing?.takenDown === true && afterPublish.listing?.onBoard === false);
  await setCookies(crew.cookies);
  await goto("/account/listing");
  check("owner's listing page says it was taken off the board, with no publish button", await evaluate(
    `document.body.innerText.toUpperCase().includes('TAKEN OFF THE BOARD BY DECKBOOK') && ![...document.querySelectorAll('button')].some(b => /on the board|off the board/i.test(b.textContent))`));
  await shot("admin-3-owner-view");
  await goto("/account");
  check("owner's account page says so too", await evaluate(`document.body.innerText.toUpperCase().includes('YOUR LISTING HAS BEEN TAKEN OFF THE BOARD')`));

  // ---------- restore ----------
  await setCookies(admin.cookies);
  await goto("/admin/listings");
  await evaluate(`${rowButton()}.click()`);
  await waitFor(async () => (await prisma.crewListing.findUnique({ where: { id: listingId } })).unlistedByAdminAt === null);
  row = await prisma.crewListing.findUnique({ where: { id: listingId } });
  check("Restore: cleared, and the listing is back on the directory as the owner left it",
    row.unlistedByAdminAt === null && row.published === true && (await publicPage("/directory")).includes(NAME));

  // ---------- the API route, as a real admin ----------
  r = await admin.post(`/api/admin/listings/${listingId}/takedown`, { takenDown: true });
  let j = await r.json().catch(() => ({}));
  check("API take-down as admin: 200 and taken down", r.status === 200 && j.takenDown === true && j.published === true, `status ${r.status}`);
  r = await admin.post(`/api/admin/listings/${listingId}/takedown`, { takenDown: false });
  j = await r.json().catch(() => ({}));
  check("API restore as admin: 200 and back", r.status === 200 && j.takenDown === false);
  r = await admin.post(`/api/admin/listings/does-not-exist/takedown`, { takenDown: true });
  check("API take-down of an unknown listing: 404", r.status === 404, `status ${r.status}`);
} catch (err) {
  check(`aborted: ${err.message}`, false);
} finally {
  const crewUser = await prisma.user.findUnique({ where: { email: crewEmail } });
  if (crewUser) {
    await prisma.crewProfileClaim.deleteMany({ where: { userId: crewUser.id } });
    await prisma.crewListing.deleteMany({ where: { ownerUserId: crewUser.id } });
    await prisma.user.delete({ where: { id: crewUser.id } });
  }
  if (adminUserId) await prisma.user.deleteMany({ where: { id: adminUserId } });
  await prisma.user.deleteMany({ where: { email: tempAdminEmail } });
  await prisma.$disconnect();
  try { ws?.close(); } catch {}
  chrome?.kill();
}
console.log(`\nscreenshots: ${OUT}`);
console.log(`${results.filter(Boolean).length}/${results.length} passed`);
process.exit(results.every(Boolean) ? 0 : 1);
