#!/usr/bin/env node
/**
 * browser-mobile-listing-drive.mjs — drives the MOBILE app's listing screen
 * (SOW v2 Addendum 1) in headless Chrome, using the app's react-native-web build
 * against the local API. It is not a substitute for a phone: it proves the screen's
 * logic and its calls to the real API, not native layout, keyboards or gestures.
 *
 * It serves the exported bundle and proxies /api to the local web server on one
 * origin (the same trick as docs/WEB-DEMO.md), rewriting the Origin header to the
 * API's own so sign-in is accepted locally.
 *
 * Prereqs: colima + `docker compose up -d`, migrations applied, `PORT=3002 pnpm dev`
 * in apps/web (finished compiling), Google Chrome, and a web export of the app made
 * OUTSIDE apps/mobile/dist (that folder belongs to the demo deploy):
 *   cd apps/mobile && EXPO_PUBLIC_API_URL=http://localhost:9100 \
 *     npx expo export --platform web --output-dir /tmp/deckbook-mobile-web
 * Then, from the repo root:
 *   node --env-file=.env.local scripts/browser-mobile-listing-drive.mjs /tmp/deckbook-mobile-web
 * Synthetic data only (G-1); the account it creates is removed afterwards.
 */
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { existsSync, readFileSync, statSync, writeFileSync, mkdtempSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { tmpdir } from "node:os";
import { createRequire } from "node:module";

const DIST = process.argv[2];
if (!DIST || !existsSync(join(DIST, "index.html"))) {
  console.error("usage: browser-mobile-listing-drive.mjs <path to an expo web export>");
  process.exit(2);
}
const API = "http://localhost:3002";
const PROXY_PORT = 9100;
const APP = `http://localhost:${PROXY_PORT}`;
const CDP_PORT = 9339;
const OUT = mkdtempSync(`${tmpdir()}/deckbook-mobile-shots-`);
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
const waitFor = async (probe, timeoutMs = 20000) => {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const value = await probe().catch(() => null);
    if (value) return value;
    await sleep(300);
  }
  return null;
};

// ---------- one origin: static bundle + /api proxy ----------
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".ttf": "font/ttf", ".png": "image/png", ".ico": "image/x-icon", ".svg": "image/svg+xml" };
const server = createServer((req, res) => {
  handle(req, res).catch((err) => {
    console.log("  [proxy error]", req.method, req.url, "—", err.message);
    if (!res.headersSent) res.writeHead(502);
    res.end();
  });
});
async function handle(req, res) {
  const url = new URL(req.url, APP);
  if (url.pathname.startsWith("/api/")) {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const headers = { ...req.headers, host: "localhost:3002", origin: API };
    delete headers["content-length"];
    const upstream = await fetch(`${API}${url.pathname}${url.search}`, {
      method: req.method, headers, redirect: "manual",
      body: ["GET", "HEAD"].includes(req.method) ? undefined : Buffer.concat(chunks),
    });
    const out = {};
    upstream.headers.forEach((v, k) => { if (!["content-encoding", "content-length", "transfer-encoding", "set-cookie"].includes(k)) out[k] = v; });
    const cookies = upstream.headers.getSetCookie();
    if (cookies.length) out["set-cookie"] = cookies;
    res.writeHead(upstream.status, out);
    res.end(Buffer.from(await upstream.arrayBuffer()));
    return;
  }
  const safe = normalize(decodeURIComponent(url.pathname)).replace(/^(\.\.[/\\])+/, "");
  const candidates = [join(DIST, safe), join(DIST, `${safe}.html`), join(DIST, safe, "index.html"), join(DIST, "index.html")];
  const file = candidates.find((f) => existsSync(f) && statSync(f).isFile());
  res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" });
  res.end(readFileSync(file));
}
await new Promise((r) => server.listen(PROXY_PORT, r));

// ---------- chrome ----------
const chrome = spawn("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", [
  "--headless=new", "--disable-gpu", "--hide-scrollbars", `--remote-debugging-port=${CDP_PORT}`,
  `--user-data-dir=${mkdtempSync(`${tmpdir()}/deckbook-chrome-`)}`, "--window-size=390,844", "about:blank",
], { stdio: "ignore" });
let ws;
let nextId = 0;
const pending = new Map();
const requestUrls = new Map();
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
  await send("Page.navigate", { url: `${APP}${path}` });
  await sleep(1500);
};
const shot = async (name) => {
  const r = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
  writeFileSync(`${OUT}/${name}.png`, Buffer.from(r.data, "base64"));
};
const text = () => evaluate("document.body.innerText");
const hasText = (t) => waitFor(async () => (await text()).toUpperCase().includes(t.toUpperCase()));
/** A real mouse click on the element a page-side expression returns. */
const click = async (finder) => {
  const box = await evaluate(`(() => { const el = ${finder}; if (!el) return null; el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
  if (!box) throw new Error(`nothing to click: ${finder.slice(0, 70)}`);
  await sleep(150);
  for (const type of ["mousePressed", "mouseReleased"]) {
    await send("Input.dispatchMouseEvent", { type, x: box.x, y: box.y, button: "left", clickCount: 1 });
  }
  await sleep(250);
};
const byLabel = (label) => `[...document.querySelectorAll('[aria-label]')].find(e => e.getAttribute('aria-label') === ${JSON.stringify(label)})`;
// Starts-with, not equals: row buttons carry a trailing chevron after their label.
const byText = (t) => `[...document.querySelectorAll('[role=button]')].find(e => e.innerText.trim().toUpperCase().startsWith(${JSON.stringify(t.toUpperCase())}))`;
const typeInto = async (label, value) => {
  await click(byLabel(label));
  await evaluate(`(() => { const el = ${byLabel(label)}; el.focus(); el.select && el.select(); })()`);
  await send("Input.insertText", { text: value });
  await sleep(120);
};

setTimeout(() => { console.log("watchdog: run exceeded 4 minutes"); process.exit(3); }, 240_000).unref();
const run = Date.now().toString(36);
const email = `e2e-mobile-${run}@example.com`;
// Random per run: the account exists only for this run and is deleted at the end.
const password = `${crypto.randomUUID()}-Aa1`;
const NAME = `Rowan Mobile${run}`;

try {
  let target;
  for (let i = 0; i < 40 && !target; i++) {
    try {
      target = (await (await fetch(`http://localhost:${CDP_PORT}/json`)).json()).find((t) => t.type === "page");
    } catch { await sleep(250); }
  }
  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res) => ws.addEventListener("open", res, { once: true }));
  ws.addEventListener("message", (ev) => {
    const msg = JSON.parse(ev.data);
    // Page-side trouble, printed as it happens — the first thing to read on a failure.
    if (msg.method === "Runtime.exceptionThrown") console.log("  [page exception]", msg.params.exceptionDetails?.exception?.description?.split("\n")[0]);
    if (msg.method === "Runtime.consoleAPICalled" && ["error", "warning"].includes(msg.params.type)) console.log(`  [page ${msg.params.type}]`, msg.params.args.map((a) => a.value ?? a.description ?? "").join(" ").slice(0, 300));
    if (msg.method === "Network.requestWillBeSent") requestUrls.set(msg.params.requestId, `${msg.params.request.method} ${msg.params.request.url.replace(/^https?:\/\/[^/]+/, "")}`);
    if (msg.method === "Network.loadingFailed") console.log("  [network failed]", msg.params.errorText, msg.params.blockedReason ?? "", requestUrls.get(msg.params.requestId) ?? "");
    if (msg.method === "Network.responseReceived" && msg.params.response.status >= 400 && msg.params.response.url.includes("/api/")) console.log("  [api]", msg.params.response.status, msg.params.response.url.replace(/^https?:\/\/[^/]+/, ""));
    const p = pending.get(msg.id);
    if (!p) return;
    pending.delete(msg.id);
    msg.error ? p.reject(new Error(msg.error.message)) : p.resolve(msg.result);
  });
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Network.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });

  // an account, signed in inside the page so the app's own client holds the session
  await goto("/");
  const signedIn = await evaluate(`(async () => {
    const post = (path, body) => fetch(path, { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const up = await post('/api/auth/sign-up/email', { email: ${JSON.stringify(email)}, password: ${JSON.stringify(password)}, name: 'E2E Mobile (synthetic)', accountType: 'CREW', disclaimerAccepted: true });
    return up.status;
  })()`);
  check("setup: crew account created through the app's origin", signedIn === 200, `status ${signedIn}`);

  const session = await evaluate(`(async () => { try { const r = await fetch('/api/auth/get-session', { credentials: 'include' }); const t = await r.text(); return r.status + ' ' + t.slice(0, 80); } catch (e) { return 'threw: ' + e.message; } })()`);
  check("setup: the session is readable through the proxy", session.startsWith("200 {"), session);

  // ---------- Account tab ----------
  await goto("/account");
  check("Account tab offers 'Create your listing'", !!(await hasText("Create your listing")));
  await shot("mobile-1-account-empty");
  await click(byText("Create your listing"));
  check("it opens the listing screen in create mode", !!(await hasText("Nothing goes on the board until you put it there")));

  // ---------- validation without a round trip ----------
  await click(byText("Save my listing"));
  check("saving an empty form shows a message per required field", !!(await hasText("Pick at least one role")) && (await text()).includes("Enter your day rate in whole dollars."));
  check("...and nothing was created", (await prisma.crewListing.count({ where: { displayName: NAME } })) === 0);

  // ---------- fill ----------
  await typeInto("Name on your listing", NAME);
  await click(byLabel("Mate"));
  await click(byLabel("Cook"));
  await click(byLabel("Miami, FL"));
  await click(byLabel("Broward"));
  await typeInto("Seasons of experience", "7");
  await typeInto("Day rate", "four hundred");
  await typeInto("Tournament day (optional)", "1800");
  await click(byLabel("sailfish"));
  await typeInto("About you", "Synthetic listing created on the mobile screen.");
  await click(byText("Save my listing"));
  await sleep(600);
  check("a bad rate is refused and only that field carries a message", (await text()).includes("Enter your day rate in whole dollars.") && !(await text()).includes("Pick at least one role"));
  const kept = await evaluate(`(() => { const el = (l) => [...document.querySelectorAll('[aria-label]')].find(e => e.getAttribute('aria-label') === l); return { name: el('Name on your listing')?.value, rate: el('Day rate')?.value, mate: el('Mate')?.getAttribute('aria-checked'), port: el('Miami, FL')?.getAttribute('aria-checked'), bio: el('About you')?.value }; })()`);
  check("everything typed and picked is still there",
    kept.name === NAME && kept.rate === "four hundred" && kept.mate === "true" && kept.port === "true" && String(kept.bio).startsWith("Synthetic"),
    JSON.stringify(kept));
  await shot("mobile-2-one-error");

  await typeInto("Day rate", "$1,250");
  await click(byText("Save my listing"));
  const row = await waitFor(() => prisma.crewListing.findFirst({ where: { displayName: NAME } }));
  check("save created the listing through the real API", !!row);
  check("'$1,250' stored as 1250; roles, port, region, fishery stored; unpublished",
    !!row && row.dayRateUsd === 1250 && row.tournamentRateUsd === 1800 && row.halfDayRateUsd === null &&
    JSON.stringify([row.roles, row.homePort, row.regions, row.fisheries, row.published]) === JSON.stringify([["MATE", "COOK"], "Miami, FL", ["Broward"], ["sailfish"], false]));
  check("screen now shows the status and the calendar", !!(await hasText("Not on the board yet")) && !!(await hasText("Days you're open")));

  // ---------- calendar ----------
  const dayLabels = await evaluate(`[...document.querySelectorAll('[role=checkbox]')].map(e => e.getAttribute('aria-label')).filter(l => /^(January|February|March|April|May|June|July|August|September|October|November|December) \\d+$/.test(l)).slice(1, 4)`);
  for (const label of dayLabels) await click(byLabel(label));
  await shot("mobile-3-days-picked");
  await click(byText("Save my open days"));
  const withDays = await waitFor(async () => {
    const l = await prisma.crewListing.findFirst({ where: { displayName: NAME } });
    return l?.openDates.length === 3 ? l : null;
  });
  check("three tapped days were saved as exactly three open days", !!withDays, JSON.stringify(withDays?.openDates));
  check("screen confirms the days were saved", !!(await hasText("Days saved.")));

  // ---------- publish / unpublish ----------
  await click(byText("Put my listing on the board"));
  check("publish: on the board in the database", !!(await waitFor(async () => (await prisma.crewListing.findFirst({ where: { displayName: NAME } }))?.published)));
  check("publish: screen says so and offers the public page", !!(await hasText("On the board")) && !!(await hasText("See your public page")));
  await shot("mobile-4-published");
  const dir = (await (await fetch(`${API}/directory`)).text()).replace(/<!-- -->/g, "");
  check("the listing is on the public directory", dir.includes(NAME));

  await goto("/account");
  check("Account tab now shows the listing and where it stands", !!(await hasText(NAME)) && !!(await hasText("On the board")) && !!(await hasText("Edit your listing")));
  await shot("mobile-5-account-with-listing");

  await click(byText("Edit your listing"));
  await hasText("Take my listing off the board");
  const prefilled = await waitFor(async () => {
    const v = await evaluate(`(() => { const el = (l) => [...document.querySelectorAll('[aria-label]')].find(e => e.getAttribute('aria-label') === l); return { rate: el('Day rate')?.value, cook: el('Cook')?.getAttribute('aria-checked'), name: el('Name on your listing')?.value }; })()`);
    return v.rate === "1250" && v.cook === "true" && v.name === NAME ? v : null;
  }, 8000);
  check("edit screen is pre-filled from the server", !!prefilled,
    JSON.stringify(await evaluate(`(() => { const el = (l) => [...document.querySelectorAll('[aria-label]')].find(e => e.getAttribute('aria-label') === l); return { rate: el('Day rate')?.value, cook: el('Cook')?.getAttribute('aria-checked'), name: el('Name on your listing')?.value, labelled: document.querySelectorAll('[aria-label]').length }; })()`)));
  await click(byText("Take my listing off the board"));
  check("take off the board: unpublished in the database", !!(await waitFor(async () => (await prisma.crewListing.findFirst({ where: { displayName: NAME } }))?.published === false)));
} catch (err) {
  check(`aborted: ${err.message}`, false);
  try { await shot("mobile-aborted"); } catch {}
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
  server.close();
}
console.log(`\nscreenshots: ${OUT}`);
console.log(`${results.filter(Boolean).length}/${results.length} passed`);
process.exit(results.every(Boolean) ? 0 : 1);
