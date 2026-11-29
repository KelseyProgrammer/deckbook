#!/usr/bin/env node
/**
 * e2e-legal-acceptance-drive.mjs — SOW v2 B2 end-to-end drive (LOCAL stack only).
 * It asks the running server which legal documents are published and then checks
 * the matching behaviour:
 *
 *   NO DOCUMENTS (how the repo ships until the client supplies text):
 *     nothing is shown, asked or recorded — sign-up works exactly as before.
 *   DOCUMENTS PUBLISHED:
 *     pages and footer links exist, sign-up is refused without agreement, and a
 *     successful sign-up records one row per document with its exact version.
 *
 * To exercise the second mode locally, temporarily give the entries in
 * apps/web/lib/legal-documents.ts a `version` and a `body` of obvious TEST text
 * (never real legal wording), run this, and restore the file. Do not commit that.
 *
 * Prereqs: colima + `docker compose up -d`, migrations applied, `PORT=3002 pnpm dev`
 * in apps/web. Then:
 *   node --env-file=.env.local scripts/e2e-legal-acceptance-drive.mjs
 * Synthetic accounts only (G-1), removed afterwards. Refuses anything but localhost.
 */
import { createRequire } from "node:module";

const requireDb = createRequire(new URL("../packages/db/package.json", import.meta.url));
const { PrismaClient } = requireDb("@prisma/client");

const BASE = process.env.E2E_BASE_URL ?? "http://localhost:3002";
const dbUrl = process.env.POSTGRES_PRISMA_URL ?? process.env.DATABASE_URL ?? "";
if (!/@(localhost|127\.0\.0\.1)[:/]/.test(dbUrl) || !/^http:\/\/(localhost|127\.0\.0\.1)[:/]/.test(BASE)) {
  console.error("Refusing to run: database and base URL must both be localhost.");
  process.exit(2);
}

const prisma = new PrismaClient();
const results = [];
function check(name, ok, detail = "") {
  results.push(ok);
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
}

const run = Date.now().toString(36);
const created = [];
const account = (tag) => {
  const email = `e2e-legal-${tag}-${run}@example.com`;
  created.push(email);
  return { email, password: `${crypto.randomUUID()}-Aa1`, name: `E2E Legal ${tag} (synthetic)` };
};
const signUp = (u, extra) =>
  fetch(`${BASE}/api/auth/sign-up/email`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: BASE },
    body: JSON.stringify({ ...u, accountType: "CREW", disclaimerAccepted: true, ...extra }),
  });
const html = async (path) => (await (await fetch(`${BASE}${path}`)).text()).replace(/<!-- -->/g, "");
const KEYS = ["terms", "privacy", "booking-agreement", "cancellation-policy"];

try {
  const legal = await (await fetch(`${BASE}/api/legal`)).json();
  const published = legal.documents ?? [];
  const required = legal.signupRequired ?? [];
  console.log(`mode: ${published.length === 0 ? "NO DOCUMENTS" : `DOCUMENTS PUBLISHED (${published.map((d) => `${d.key}@${d.version}`).join(", ")})`}\n`);

  const signUpPage = await html("/sign-up");
  const home = await html("/");

  if (published.length === 0) {
    check("api: no documents and nothing required", required.length === 0);
    for (const key of KEYS) {
      check(`page: /legal/${key} does not exist`, (await fetch(`${BASE}/legal/${key}`)).status === 404);
    }
    check("footer: no legal links", !home.includes("/legal/"));
    check("sign-up page: no agreement checkbox", !signUpPage.includes('name="legal"'));

    const plain = account("plain");
    let r = await signUp(plain);
    check("sign-up works exactly as before, with nothing extra sent", r.status === 200, `status ${r.status}`);
    let user = await prisma.user.findUnique({ where: { email: plain.email } });
    check("no agreement is recorded on the account", user?.legalAccepted === false);
    check("no acceptance rows are written", (await prisma.legalAcceptance.count({ where: { userId: user.id } })) === 0);

    const eager = account("eager");
    r = await signUp(eager, { legalAccepted: true });
    user = await prisma.user.findUnique({ where: { email: eager.email } });
    check("a client that sends agreement anyway is not recorded as agreeing to documents that don't exist",
      r.status === 200 && user?.legalAccepted === false && (await prisma.legalAcceptance.count({ where: { userId: user.id } })) === 0);
  } else {
    check("api: lists title, version and path — never the wording",
      published.every((d) => d.title && d.version && d.path === `/legal/${d.key}` && !("body" in d)));
    for (const d of published) {
      const res = await fetch(`${BASE}${d.path}`);
      const page = (await res.text()).replace(/<!-- -->/g, "");
      check(`page: ${d.path} shows the title and its version`, res.status === 200 && page.includes(d.title) && page.includes(d.version));
      check(`footer: links to ${d.title}`, home.includes(`href="${d.path}"`));
    }
    for (const key of KEYS.filter((k) => !published.some((d) => d.key === k))) {
      check(`page: unsupplied /legal/${key} does not exist`, (await fetch(`${BASE}/legal/${key}`)).status === 404);
    }

    if (required.length > 0) {
      check("sign-up page: agreement checkbox with a link to every required document",
        signUpPage.includes('name="legal"') && required.every((k) => signUpPage.includes(`/legal/${k}`)));

      const refused = account("refused");
      let r = await signUp(refused);
      let j = await r.json().catch(() => ({}));
      check("sign-up without agreement is refused, naming the documents", r.status === 400 && /You must agree to the /.test(j.message ?? ""), `${r.status} ${j.message ?? ""}`);
      check("...and no account was created", !(await prisma.user.findUnique({ where: { email: refused.email } })));
      r = await signUp(account("stringy"), { legalAccepted: "yes" });
      check("a non-boolean agreement is refused", r.status >= 400, `status ${r.status}`);

      const agreed = account("agreed");
      const before = Date.now();
      r = await signUp(agreed, { legalAccepted: true });
      check("sign-up with agreement succeeds", r.status === 200, `status ${r.status}`);
      const user = await prisma.user.findUnique({ where: { email: agreed.email } });
      check("the account is marked as having agreed", user?.legalAccepted === true);
      const rows = await prisma.legalAcceptance.findMany({ where: { userId: user.id }, orderBy: { documentKey: "asc" } });
      const want = published.filter((d) => required.includes(d.key)).map((d) => `${d.key}@${d.version}`).sort();
      check("one acceptance row per required document, each with its exact version",
        JSON.stringify(rows.map((x) => `${x.documentKey}@${x.version}`).sort()) === JSON.stringify(want),
        rows.map((x) => `${x.documentKey}@${x.version}`).join(", "));
      check("rows are stamped SIGNUP at the time of sign-up",
        rows.length > 0 && rows.every((x) => x.context === "SIGNUP" && Math.abs(x.acceptedAt.getTime() - before) < 60_000));
      check("rows hold no personal data — id, document, version, context, time only",
        rows.every((x) => JSON.stringify(Object.keys(x).sort()) === JSON.stringify(["acceptedAt", "context", "documentKey", "id", "userId", "version"])));
    } else {
      check("sign-up page: no checkbox when nothing is required at sign-up", !signUpPage.includes('name="legal"'));
    }
  }
} catch (err) {
  check(`drive aborted: ${err.message}`, false);
} finally {
  const users = await prisma.user.findMany({ where: { email: { in: created } }, select: { id: true } });
  const ids = users.map((u) => u.id);
  await prisma.legalAcceptance.deleteMany({ where: { userId: { in: ids } } });
  await prisma.user.deleteMany({ where: { id: { in: ids } } });
  await prisma.$disconnect();
}
const passed = results.filter(Boolean).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
