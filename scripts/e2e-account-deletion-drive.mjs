#!/usr/bin/env node
/**
 * e2e-account-deletion-drive.mjs — SOW v2 A1 end-to-end drive (LOCAL stack only,
 * Stripe TEST MODE). Exercises the real routes: sign-up, claim, credential upload,
 * the blocker read, Better Auth delete-user, then checks Postgres, MinIO and Stripe.
 *
 * Prereqs: colima + `docker compose up -d`, migrations applied, `PORT=3002 pnpm dev`
 * in apps/web. Then:
 *   node --env-file=.env.local scripts/e2e-account-deletion-drive.mjs
 * All data synthetic (G-1); only e2e-del-* accounts and their bookings are touched.
 * Refuses to run against anything but localhost.
 */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const requireDb = createRequire(new URL("../packages/db/package.json", import.meta.url));
const { PrismaClient } = requireDb("@prisma/client");
const requirePayments = createRequire(new URL("../packages/payments/package.json", import.meta.url));
const Stripe = requirePayments("stripe");
const requireWeb = createRequire(new URL("../apps/web/package.json", import.meta.url));
const { S3Client, HeadObjectCommand } = requireWeb("@aws-sdk/client-s3");

const BASE = process.env.E2E_BASE_URL ?? "http://localhost:3002";
const dbUrl = process.env.POSTGRES_PRISMA_URL ?? process.env.DATABASE_URL ?? "";
if (!/@(localhost|127\.0\.0\.1)[:/]/.test(dbUrl) || !/^http:\/\/(localhost|127\.0\.0\.1)[:/]/.test(BASE)) {
  console.error("Refusing to run: database and base URL must both be localhost.");
  process.exit(2);
}
if (!String(process.env.STRIPE_SECRET_KEY).startsWith("sk_test_")) {
  console.error("Refusing to run: STRIPE_SECRET_KEY is not a test-mode key.");
  process.exit(2);
}

const prisma = new PrismaClient();
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
const BUCKET = process.env.S3_BUCKET ?? "credential-docs";
const s3 = new S3Client({
  endpoint: process.env.S3_ENDPOINT,
  region: process.env.S3_REGION ?? "us-east-1",
  forcePathStyle: true,
  credentials: {
    accessKeyId: process.env.S3_ACCESS_KEY ?? "",
    secretAccessKey: process.env.S3_SECRET_KEY ?? "",
  },
});
const seed = JSON.parse(readFileSync(new URL("../apps/web/data/seed-crew.json", import.meta.url)));

const run = Date.now().toString(36);
const mk = (role) => ({
  email: `e2e-del-${role}-${run}@example.com`,
  password: `e2e-del-${role}-pass-1`,
  name: `E2E Delete ${role} (synthetic)`,
});

const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
}

async function signUp(u, accountType) {
  const res = await fetch(`${BASE}/api/auth/sign-up/email`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: BASE },
    body: JSON.stringify({ ...u, accountType, disclaimerAccepted: true }),
  });
  if (!res.ok) throw new Error(`sign-up ${accountType}: ${res.status} ${await res.text()}`);
  return prisma.user.findUnique({ where: { email: u.email } });
}

async function signInRaw(u) {
  return fetch(`${BASE}/api/auth/sign-in/email`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: BASE },
    body: JSON.stringify({ email: u.email, password: u.password }),
  });
}

async function signIn(u) {
  const res = await signInRaw(u);
  if (!res.ok) throw new Error(`sign-in: ${res.status} ${await res.text()}`);
  const cookie = res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
  return {
    get: (path) => fetch(`${BASE}${path}`, { headers: { cookie } }),
    post: (path, body) =>
      fetch(`${BASE}${path}`, {
        method: "POST",
        headers: { "content-type": "application/json", cookie, origin: BASE },
        body: JSON.stringify(body ?? {}),
      }),
  };
}

const isoDay = (n) => new Date(Date.now() + n * 86400_000).toISOString().slice(0, 10);
const newBooking = (profileId, boatUserId) =>
  prisma.booking.create({
    data: {
      crewProfileId: profileId,
      boatUserId,
      tripType: "FULL_DAY",
      dates: [isoDay(7)],
      rateCents: 40000,
      feeCents: 4000,
      state: "REQUESTED",
      piAttestedAt: new Date(),
    },
  });

async function objectExists(key) {
  try {
    await s3.send(new HeadObjectCommand({ Bucket: BUCKET, Key: key }));
    return true;
  } catch (err) {
    if (err.name === "NotFound" || err.$metadata?.httpStatusCode === 404) return false;
    throw err;
  }
}

/** A seed profile nobody has claimed, uploaded to, or booked. */
async function freeProfile() {
  for (const p of seed.profiles) {
    const [claim, docs, bookings] = await Promise.all([
      prisma.crewProfileClaim.findUnique({ where: { profileId: p.id } }),
      prisma.credentialDoc.count({ where: { profileId: p.id } }),
      prisma.booking.count({ where: { crewProfileId: p.id } }),
    ]);
    if (!claim && docs === 0 && bookings === 0) return p;
  }
  throw new Error("no free seed profile left — reset the local database volume");
}

const PDF = Buffer.from(
  "%PDF-1.1\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n" +
    "3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 100]>>endobj\nxref\n0 4\ntrailer<</Root 1 0 R/Size 4>>\n%%EOF",
);

// ---------- Flow 1: BOAT account ----------
async function flowBoat() {
  const BOAT = mk("boat");
  const boat = await signUp(BOAT, "BOAT");
  const as = await signIn(BOAT);
  const profile = await freeProfile();
  const booking = await newBooking(profile.id, boat.id);

  let r = await as.get("/api/account/deletion");
  let j = await r.json();
  check("boat: blocker read lists the open booking",
    r.status === 200 && j.canDelete === false && j.blockers?.[0]?.bookingId === booking.id);

  r = await fetch(`${BASE}/account/delete`, { headers: { cookie: "" }, redirect: "manual" });
  check("boat: delete page requires sign-in", r.status >= 300 && r.status < 400, `status ${r.status}`);

  r = await as.get("/account/delete");
  const html = await r.text();
  check("boat: delete page renders while blocked", r.status === 200 && !html.includes('name="password"'),
    `status ${r.status}; password form ${html.includes('name="password"') ? "shown" : "withheld"}`);

  r = await as.post("/api/auth/delete-user", { password: BOAT.password });
  j = await r.json().catch(() => ({}));
  check("boat: delete refused with open booking", r.status === 400 && /open bookings/.test(j.message ?? ""),
    `${r.status} ${j.message ?? ""}`);
  check("boat: account intact after refusal",
    !!(await prisma.user.findUnique({ where: { id: boat.id } })) &&
      !(await prisma.accountDeletionRecord.findUnique({ where: { id: boat.id } })));

  r = await as.post(`/api/bookings/${booking.id}/event`, { event: "CANCEL_BOAT" });
  check("boat: cancels the request through the real route", r.status === 200, `status ${r.status}`);

  r = await as.get("/api/account/deletion");
  j = await r.json();
  check("boat: no blockers after cancel", j.canDelete === true && j.blockers.length === 0);

  r = await as.post("/api/auth/delete-user", { password: "not-the-password" });
  j = await r.json().catch(() => ({}));
  check("boat: wrong password refused", r.status >= 400 && !!(await prisma.user.findUnique({ where: { id: boat.id } })),
    `${r.status} ${j.code ?? ""}`);

  r = await as.post("/api/auth/delete-user", { password: BOAT.password });
  check("boat: delete succeeds", r.status === 200, `status ${r.status} ${r.ok ? "" : await r.text()}`);

  check("boat: user row gone", !(await prisma.user.findUnique({ where: { id: boat.id } })));
  check("boat: sessions gone", (await prisma.session.count({ where: { userId: boat.id } })) === 0);
  check("boat: login accounts gone", (await prisma.account.count({ where: { userId: boat.id } })) === 0);
  const kept = await prisma.booking.findUnique({ where: { id: booking.id } });
  check("boat: booking row kept as a financial record", kept?.boatUserId === boat.id && kept.state === "CANCELLED_BOAT");
  const rec = await prisma.accountDeletionRecord.findUnique({ where: { id: boat.id } });
  check("boat: deletion record written (type only, no Stripe id)",
    rec?.accountType === "BOAT" && rec.stripeAccountId === null && rec.stripeCloseState === null);
  r = await as.get("/api/account/deletion");
  check("boat: old session cookie no longer works", r.status === 401, `status ${r.status}`);
  r = await signInRaw(BOAT);
  check("boat: can't sign in again", r.status === 401, `status ${r.status}`);
  r = await as.get(`/api/bookings/${booking.id}`);
  check("boat: booking not readable without a session", r.status === 401 || r.status === 404, `status ${r.status}`);
}

// ---------- Flow 2: CREW account with claim, document, Stripe account ----------
async function flowCrew() {
  const CREW = mk("crew");
  const OTHER_BOAT = mk("boat2");
  const crew = await signUp(CREW, "CREW");
  const otherBoat = await signUp(OTHER_BOAT, "BOAT");
  const as = await signIn(CREW);
  const asBoat = await signIn(OTHER_BOAT);
  const profile = await freeProfile();

  let r = await as.post("/api/claim", { profileId: profile.id });
  check("crew: claims a profile", r.status === 200, `status ${r.status}`);

  // credential upload through the real 3-step protocol
  r = await as.post("/api/credentials/begin", { kind: "STCW_BASIC", contentType: "application/pdf", sizeBytes: PDF.length });
  const begin = await r.json();
  check("crew: upload begin", r.status === 200 && !!begin.putUrl, `status ${r.status} ${begin.error ?? ""}`);
  const put = await fetch(begin.putUrl, { method: "PUT", headers: { "content-type": "application/pdf" }, body: PDF });
  check("crew: object PUT to storage", put.ok, `status ${put.status}`);
  r = await as.post("/api/credentials/confirm", { docId: begin.docId, s3Key: begin.s3Key, kind: "STCW_BASIC" });
  check("crew: upload confirm", r.status === 200, `status ${r.status} ${r.ok ? "" : await r.text()}`);
  const doc = await prisma.credentialDoc.findUnique({ where: { id: begin.docId } });
  check("crew: doc row + object exist before delete", !!doc && (await objectExists(begin.s3Key)));

  // a real test-mode recipient account, same shape as packages/payments createExpressAccount
  const acct = await stripe.v2.core.accounts.create({
    display_name: CREW.email,
    contact_email: CREW.email,
    identity: { country: "us", entity_type: "individual" },
    dashboard: "express",
    defaults: { currency: "usd", responsibilities: { fees_collector: "application", losses_collector: "application" } },
    configuration: { recipient: { capabilities: { stripe_balance: { stripe_transfers: { requested: true } } } } },
  });
  await prisma.crewProfileClaim.update({ where: { userId: crew.id }, data: { stripeAccountId: acct.id } });

  const booking = await newBooking(profile.id, otherBoat.id);
  r = await as.get("/api/account/deletion");
  let j = await r.json();
  check("crew: blocker read lists the incoming request", j.canDelete === false && j.blockers?.[0]?.bookingId === booking.id);

  r = await as.post("/api/auth/delete-user", { password: CREW.password });
  j = await r.json().catch(() => ({}));
  check("crew: delete refused with open booking", r.status === 400, `${r.status} ${j.message ?? ""}`);
  check("crew: nothing removed by the refused attempt",
    !!(await prisma.credentialDoc.findUnique({ where: { id: begin.docId } })) &&
      (await objectExists(begin.s3Key)) &&
      !!(await prisma.crewProfileClaim.findUnique({ where: { userId: crew.id } })));

  r = await as.post(`/api/bookings/${booking.id}/event`, { event: "CREW_DECLINE" });
  check("crew: declines the request through the real route", r.status === 200, `status ${r.status}`);

  r = await as.post("/api/auth/delete-user", { password: CREW.password });
  check("crew: delete succeeds", r.status === 200, `status ${r.status} ${r.ok ? "" : await r.text()}`);

  check("crew: user row gone", !(await prisma.user.findUnique({ where: { id: crew.id } })));
  check("crew: claim gone", !(await prisma.crewProfileClaim.findUnique({ where: { profileId: profile.id } })));
  check("crew: doc row gone", !(await prisma.credentialDoc.findUnique({ where: { id: begin.docId } })));
  check("crew: storage object gone", !(await objectExists(begin.s3Key)));
  check("crew: unverified doc leaves no removal record",
    !(await prisma.credentialDocDeletion.findUnique({ where: { id: begin.docId } })));
  const kept = await prisma.booking.findUnique({ where: { id: booking.id } });
  check("crew: booking row kept", kept?.crewProfileId === profile.id && kept.state === "CANCELLED_CREW");
  const rec = await prisma.accountDeletionRecord.findUnique({ where: { id: crew.id } });
  check("crew: deletion record holds type + Stripe id, close state CLOSED",
    rec?.accountType === "CREW" && rec.stripeAccountId === acct.id && rec.stripeCloseState === "CLOSED",
    `closeState ${rec?.stripeCloseState}`);
  const after = await stripe.v2.core.accounts.retrieve(acct.id).catch((e) => ({ error: e.message }));
  check("crew: Stripe reports the recipient account closed", after.closed === true || !!after.error,
    after.error ? `retrieve error: ${after.error}` : `closed=${after.closed}`);

  r = await asBoat.get(`/api/bookings/${booking.id}`);
  check("crew: the boat can still read its booking after the crew account is gone", r.status === 200, `status ${r.status}`);
  for (const path of ["/account", "/bookings", `/bookings/${booking.id}`, "/api/bookings", `/crew/${profile.id}`, "/directory", "/"]) {
    r = await asBoat.get(path);
    check(`crew: boat still gets ${path.replace(booking.id, ":id").replace(profile.id, ":profile")} after the crew account is gone`,
      r.status === 200, `status ${r.status}`);
  }

  // freed profile with booking history must not be claimable (D-1)
  const NEXT = mk("crew2");
  await signUp(NEXT, "CREW");
  const asNext = await signIn(NEXT);
  r = await asNext.post("/api/claim", { profileId: profile.id });
  check("crew: freed profile with booking history can't be re-claimed", r.status === 409, `status ${r.status}`);
}

// ---------- Flow 3: the crew side of a booking whose boat account is gone ----------
async function flowSurvivingCrew() {
  const CREW = mk("crew3");
  const BOAT = mk("boat3");
  await signUp(CREW, "CREW");
  const boat = await signUp(BOAT, "BOAT");
  const asCrew = await signIn(CREW);
  const asBoat = await signIn(BOAT);
  const profile = await freeProfile();
  let r = await asCrew.post("/api/claim", { profileId: profile.id });
  if (r.status !== 200) throw new Error(`claim: ${r.status}`);
  const booking = await newBooking(profile.id, boat.id);
  r = await asBoat.post(`/api/bookings/${booking.id}/event`, { event: "CANCEL_BOAT" });
  if (r.status !== 200) throw new Error(`cancel: ${r.status}`);
  r = await asBoat.post("/api/auth/delete-user", { password: BOAT.password });
  check("survivor: boat account deleted", r.status === 200, `status ${r.status}`);
  for (const path of ["/account", "/bookings", `/bookings/${booking.id}`, "/api/bookings", `/api/bookings/${booking.id}`]) {
    r = await asCrew.get(path);
    check(`survivor: crew still gets ${path.replace(booking.id, ":id")} after the boat account is gone`,
      r.status === 200, `status ${r.status}`);
  }
  r = await asCrew.get("/api/account/deletion");
  const j = await r.json();
  check("survivor: crew with only closed bookings can delete", j.canDelete === true);
}

// ---------- Flow 4: a crew member with their OWN listing (SOW v2 Addendum 1) ----------
async function flowCrewWithListing() {
  const CREW = mk("crew4");
  const BOAT = mk("boat4");
  const NAME = `Listing Owner ${run}`;
  const crew = await signUp(CREW, "CREW");
  await signUp(BOAT, "BOAT");
  const as = await signIn(CREW);
  const asBoat = await signIn(BOAT);
  const page = async (path) => (await (await fetch(`${BASE}${path}`)).text()).replace(/<!-- -->/g, "");

  let r = await as.post("/api/listing", { displayName: NAME, roles: ["MATE"], homePort: "Miami, FL", dayRateUsd: 400 });
  const listingId = (await r.json()).listing?.id;
  check("listing: crew creates and publishes their own listing", r.status === 201 && !!listingId);
  await as.post("/api/listing/publish", { published: true });
  check("listing: it is on the directory before deletion", (await page("/directory")).includes(NAME));

  r = await asBoat.post("/api/bookings", { crewProfileId: listingId, tripType: "FULL_DAY", startDate: isoDay(5), days: 1, piAttested: true });
  const bookingId = (await r.json().catch(() => ({}))).id;
  check("listing: a boat sends it a request", r.status === 201 && !!bookingId, `status ${r.status}`);

  r = await as.post("/api/auth/delete-user", { password: CREW.password });
  check("listing: delete refused while the request is open", r.status === 400, `status ${r.status}`);
  check("listing: the refused attempt left the listing in place",
    !!(await prisma.crewListing.findUnique({ where: { id: listingId } })) && (await page("/directory")).includes(NAME));

  r = await as.post(`/api/bookings/${bookingId}/event`, { event: "CREW_DECLINE" });
  check("listing: crew declines the request", r.status === 200, `status ${r.status}`);
  r = await as.post("/api/auth/delete-user", { password: CREW.password });
  check("listing: delete succeeds", r.status === 200, `status ${r.status} ${r.ok ? "" : await r.text()}`);

  check("listing: the listing row is gone", !(await prisma.crewListing.findUnique({ where: { id: listingId } })));
  check("listing: the claim is gone", !(await prisma.crewProfileClaim.findUnique({ where: { profileId: listingId } })));
  check("listing: the user row is gone", !(await prisma.user.findUnique({ where: { id: crew.id } })));
  check("listing: off the directory, and its public page is gone",
    !(await page("/directory")).includes(NAME) && (await fetch(`${BASE}/crew/${listingId}`)).status === 404);
  const kept = await prisma.booking.findUnique({ where: { id: bookingId } });
  check("listing: the booking row is kept, still pointing at the profile id", kept?.crewProfileId === listingId && kept.state === "CANCELLED_CREW");

  r = await asBoat.get(`/api/bookings/${bookingId}`);
  const detail = await r.json().catch(() => ({}));
  check("listing: the boat's booking still loads, with no name left on it", r.status === 200 && detail.booking?.counterpartyName === "Crew", detail.booking?.counterpartyName);
  r = await asBoat.get(`/bookings/${bookingId}`);
  const ledger = (await r.text()).replace(/<!-- -->/g, "");
  check("listing: the boat's booking PAGE still opens and does not show the deleted name", r.status === 200 && !ledger.includes(NAME), `status ${r.status}`);
  r = await asBoat.get("/bookings");
  check("listing: the boat's bookings list still opens", r.status === 200, `status ${r.status}`);

  const NEXT = mk("crew5");
  await signUp(NEXT, "CREW");
  const asNext = await signIn(NEXT);
  r = await asNext.post("/api/claim", { profileId: listingId });
  check("listing: the deleted listing's id cannot be taken over by another account", r.status === 404, `status ${r.status}`);
  r = await asBoat.post("/api/bookings", { crewProfileId: listingId, tripType: "FULL_DAY", startDate: isoDay(6), days: 1, piAttested: true });
  check("listing: no new request can be sent to the deleted listing", r.status === 400, `status ${r.status}`);
}

try {
  await flowBoat();
  await flowCrew();
  await flowSurvivingCrew();
  await flowCrewWithListing();
} catch (err) {
  check(`drive aborted: ${err.message}`, false);
} finally {
  await prisma.$disconnect();
}
const failed = results.filter((x) => !x.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
