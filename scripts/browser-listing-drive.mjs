#!/usr/bin/env node
/**
 * browser-listing-drive.mjs — drives the real /account/listing page in headless
 * Chrome over the DevTools protocol (SOW v2 Addendum 1). LOCAL stack only.
 * Covers what the API drive cannot: the form itself — field messages, that a
 * rejected save keeps everything typed and ticked (including the port dropdown),
 * the availability calendar, the publish buttons, and phone width.
 *
 * Prereqs: colima + `docker compose up -d`, migrations applied, `PORT=3002 pnpm dev`
 * in apps/web (let it finish compiling first), Google Chrome installed. Then:
 *   node --env-file=.env.local scripts/browser-listing-drive.mjs
 * Screenshots go to a fresh temp folder, printed at the end. Synthetic data only
 * (G-1); the account it creates is removed afterwards.
 */
import { spawn } from "node:child_process";
import { writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { createRequire } from "node:module";

const OUT = mkdtempSync(`${tmpdir()}/deckbook-listing-shots-`);
const BASE = "http://localhost:3002";
const PORT = 9337;
const requireDb = createRequire(new URL("../packages/db/package.json", import.meta.url));
const { PrismaClient } = requireDb("@prisma/client");
if (!/@(localhost|127\.0\.0\.1)[:/]/.test(process.env.POSTGRES_PRISMA_URL ?? "")) {
  console.error("refusing: database is not localhost");
  process.exit(2);
}
const prisma = new PrismaClient();
const results = [];
const check = (name, ok, detail = "") => {
  results.push(ok);
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const run = Date.now().toString(36);
const email = `e2e-browser-${run}@example.com`;
// Random per run: the account exists only for this run and is deleted at the end.
const password = `${crypto.randomUUID()}-Aa1`;
const NAME = `Brook Chrome${run}`;

const chrome = spawn("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", [
  "--headless=new", "--disable-gpu", "--hide-scrollbars", `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${mkdtempSync(`${tmpdir()}/deckbook-chrome-`)}`, "--window-size=1280,1400", "about:blank",
], { stdio: "ignore" });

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
const shot = async (name, fullPage = true) => {
  const r = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: fullPage });
  writeFileSync(`${OUT}/${name}.png`, Buffer.from(r.data, "base64"));
};

try {
  // account + session cookie over the API
  let res = await fetch(`${BASE}/api/auth/sign-up/email`, {
    method: "POST", headers: { "content-type": "application/json", origin: BASE },
    body: JSON.stringify({ email, password, name: "E2E Browser (synthetic)", accountType: "CREW", disclaimerAccepted: true }),
  });
  if (!res.ok) throw new Error(`sign-up ${res.status}`);
  res = await fetch(`${BASE}/api/auth/sign-in/email`, {
    method: "POST", headers: { "content-type": "application/json", origin: BASE },
    body: JSON.stringify({ email, password }),
  });
  const cookies = res.headers.getSetCookie().map((c) => c.split(";")[0]);

  // connect to the page target
  let target;
  for (let i = 0; i < 40 && !target; i++) {
    try {
      const list = await (await fetch(`http://localhost:${PORT}/json`)).json();
      target = list.find((t) => t.type === "page");
    } catch { await sleep(250); }
  }
  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  ws.addEventListener("message", (ev) => {
    const msg = JSON.parse(ev.data);
    const p = pending.get(msg.id);
    if (!p) return;
    pending.delete(msg.id);
    msg.error ? p.reject(new Error(msg.error.message)) : p.resolve(msg.result);
  });
  await send("Page.enable");
  await send("Runtime.enable");
  for (const c of cookies) {
    const [name, ...rest] = c.split("=");
    await send("Network.setCookie", { name, value: rest.join("="), url: BASE });
  }

  // ---------- account page entry ----------
  await goto("/account");
  check("account page offers 'Create your listing'", await evaluate(`[...document.querySelectorAll('a')].some(a => a.textContent.trim() === 'Create your listing' && a.getAttribute('href') === '/account/listing')`));

  // ---------- empty form ----------
  await goto("/account/listing");
  check("listing page renders the create form", await evaluate(`document.querySelector('h1')?.textContent.includes('Create your listing') && !!document.querySelector('form.listing__form')`));
  check("no calendar before the listing exists", await evaluate(`!document.querySelector('.listing__calendar')`));
  await shot("listing-1-empty");

  // submit empty → field errors from the server, nothing saved
  await evaluate(`document.querySelector('form.listing__form button[type=submit]').click()`);
  await sleep(2500);
  const errs = await evaluate(`[...document.querySelectorAll('.listing__field-error')].map(e => e.textContent.trim())`);
  check("empty submit shows a message per required field", errs.length >= 4, `${errs.length} messages`);
  check("...and created nothing", (await prisma.crewListing.count({ where: { displayName: NAME } })) === 0);
  await shot("listing-2-errors");

  // ---------- fill and save ----------
  await evaluate(`(() => {
    const set = (sel, v) => { const el = document.querySelector(sel); const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); };
    set('input[name=displayName]', ${JSON.stringify(NAME)});
    set('select[name=homePort]', 'Miami, FL');
    set('input[name=yearsExperience]', '7');
    set('input[name=dayRateUsd]', 'four hundred');
    set('input[name=tournamentRateUsd]', '1800');
    set('textarea[name=bio]', 'Synthetic listing created through the real form.');
    for (const [n, v] of [['roles','MATE'],['roles','COOK'],['regions','Broward'],['fisheries','sailfish'],['vesselExperience','express']]) {
      document.querySelector('input[name="' + n + '"][value="' + v + '"]').click();
    }
  })()`);
  await evaluate(`document.querySelector('form.listing__form button[type=submit]').click()`);
  await sleep(3000);
  check("one bad field: rejected, nothing created", (await prisma.crewListing.count({ where: { displayName: NAME } })) === 0);
  check("one bad field: everything typed and ticked is still there", await evaluate(`document.querySelector('input[name=displayName]').value === ${JSON.stringify(NAME)} && document.querySelector('input[name=dayRateUsd]').value === 'four hundred' && document.querySelector('textarea[name=bio]').value.startsWith('Synthetic') && document.querySelector('select[name=homePort]').value === 'Miami, FL' && document.querySelector('input[name="roles"][value="COOK"]').checked && document.querySelector('input[name="fisheries"][value="sailfish"]').checked`));
  check("one bad field: only the rate carries a message", JSON.stringify(await evaluate(`[...document.querySelectorAll('.listing__field-error')].map(e => e.textContent.trim())`)) === JSON.stringify(["Enter your day rate in whole dollars."]));
  await shot("listing-2b-one-error");
  await evaluate(`(() => { const el = document.querySelector('input[name=dayRateUsd]'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, '$1,250'); el.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await evaluate(`document.querySelector('form.listing__form button[type=submit]').click()`);
  await sleep(3500);
  check("after a good save the form still shows what was saved", await evaluate(`document.querySelector('input[name=displayName]').value === ${JSON.stringify(NAME)} && document.body.textContent.includes('Saved.')`));
  const row = await prisma.crewListing.findFirst({ where: { displayName: NAME } });
  check("form save created the listing", !!row);
  check("rate typed as '$1,250' stored as 1250; optional half-day left empty", row?.dayRateUsd === 1250 && row?.halfDayRateUsd === null && row?.tournamentRateUsd === 1800);
  check("picked roles, region, fishery and vessel stored", JSON.stringify([row?.roles, row?.regions, row?.fisheries, row?.vesselExperience]) === JSON.stringify([["MATE", "COOK"], ["Broward"], ["sailfish"], ["express"]]));
  check("new listing starts unpublished", row?.published === false);

  await goto("/account/listing");
  check("page now shows the listing, not on the board, with the calendar", await evaluate(`document.querySelector('h1')?.textContent.includes(${JSON.stringify(NAME)}) && document.body.textContent.includes('Not on the board yet') && !!document.querySelector('.listing__calendar')`));
  check("form is pre-filled with the saved values", await evaluate(`document.querySelector('input[name=dayRateUsd]').value === '1250' && document.querySelector('input[name="roles"][value="COOK"]').checked && document.querySelector('select[name=homePort]').value === 'Miami, FL'`));

  // ---------- open days ----------
  const picked = await evaluate(`(() => { const boxes = [...document.querySelectorAll('.listing__calendar input[name=openDates]')]; const chosen = [boxes[1], boxes[2], boxes[5]]; chosen.forEach(b => b.click()); return chosen.map(b => b.value); })()`);
  await shot("listing-3-days-picked");
  await evaluate(`document.querySelector('.listing__calendar-foot button').click()`);
  await sleep(3500);
  const afterDays = await prisma.crewListing.findFirst({ where: { displayName: NAME } });
  check("saving the calendar stored exactly the three days tapped", JSON.stringify(afterDays?.openDates) === JSON.stringify(picked), JSON.stringify(afterDays?.openDates));
  check("page confirms and keeps the days checked", await evaluate(`document.body.textContent.includes('Days saved.') && document.querySelectorAll('.listing__calendar input[name=openDates]:checked').length === 3`));

  // ---------- publish ----------
  await evaluate(`[...document.querySelectorAll('button')].find(b => b.textContent.includes('Put my listing on the board')).click()`);
  await sleep(3500);
  check("publish button put it on the board", (await prisma.crewListing.findFirst({ where: { displayName: NAME } }))?.published === true);
  await goto("/account/listing");
  check("the disclaimer appears once on the page (the footer)", await evaluate(`(document.body.innerText.match(/directory and booking marketplace/g) || []).length === 1`));
  check("page says it is on the board and links to the public page", await evaluate(`document.body.textContent.includes('On the board') && [...document.querySelectorAll('a')].some(a => a.textContent.includes('See your public page'))`));
  await shot("listing-4-published");
  const dir = (await (await fetch(`${BASE}/directory`)).text()).replace(/<!-- -->/g, "");
  check("the listing is on the public directory", dir.includes(NAME));

  // ---------- phone width ----------
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await goto("/account/listing");
  check("no sideways scroll at phone width", await evaluate(`document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1`), String(await evaluate(`document.documentElement.scrollWidth + ' vs ' + document.documentElement.clientWidth`)));
  await shot("listing-5-phone");
  await send("Emulation.clearDeviceMetricsOverride");

  // ---------- take it off again ----------
  await goto("/account/listing");
  await evaluate(`[...document.querySelectorAll('button')].find(b => b.textContent.includes('Take my listing off the board')).click()`);
  await sleep(3500);
  check("take-off button unpublished it", (await prisma.crewListing.findFirst({ where: { displayName: NAME } }))?.published === false);
} catch (err) {
  check(`aborted: ${err.message}`, false);
} finally {
  const user = await prisma.user.findUnique({ where: { email } });
  if (user) {
    await prisma.crewProfileClaim.deleteMany({ where: { userId: user.id } });
    await prisma.crewListing.deleteMany({ where: { ownerUserId: user.id } });
    await prisma.user.delete({ where: { id: user.id } });
  }
  await prisma.$disconnect();
  try { ws?.close(); } catch {}
  chrome.kill();
}
console.log(`\nscreenshots: ${OUT}`);
console.log(`\n${results.filter(Boolean).length}/${results.length} passed`);
process.exit(results.every(Boolean) ? 0 : 1);
