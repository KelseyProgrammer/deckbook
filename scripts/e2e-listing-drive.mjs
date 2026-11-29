#!/usr/bin/env node
/**
 * e2e-listing-drive.mjs — SOW v2 Addendum 1 end-to-end drive (LOCAL stack only).
 * Drives the real listing API as a crew member and a boat: create, validation,
 * edit, availability, publish, the public board and mobile feed, a booking request
 * that turns a day BOOKED, unpublish, and the admin route's hidden 404.
 *
 * Prereqs: colima + `docker compose up -d`, migrations applied, `PORT=3002 pnpm dev`
 * in apps/web. Then:
 *   node --env-file=.env.local scripts/e2e-listing-drive.mjs
 * All data synthetic (G-1); only e2e-list-* accounts and what they create are
 * touched, and everything is removed at the end. Refuses anything but localhost.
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
const mk = (role) => ({
  email: `e2e-list-${role}-${run}@example.com`,
  password: `e2e-list-${role}-pass-1`,
  name: `E2E Listing ${role} (synthetic)`,
});
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date());
const plus = (n) => new Date(Date.parse(`${today}T00:00:00Z`) + n * 86400_000).toISOString().slice(0, 10);

async function signUp(u, accountType) {
  const res = await fetch(`${BASE}/api/auth/sign-up/email`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: BASE },
    body: JSON.stringify({ ...u, accountType, disclaimerAccepted: true }),
  });
  if (!res.ok) throw new Error(`sign-up ${accountType}: ${res.status} ${await res.text()}`);
  const signIn = await fetch(`${BASE}/api/auth/sign-in/email`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: BASE },
    body: JSON.stringify({ email: u.email, password: u.password }),
  });
  if (!signIn.ok) throw new Error(`sign-in ${accountType}: ${signIn.status}`);
  const cookie = signIn.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
  const send = (method) => (path, body) =>
    fetch(`${BASE}${path}`, {
      method,
      headers: { "content-type": "application/json", cookie, origin: BASE },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  return { get: (path) => fetch(`${BASE}${path}`, { headers: { cookie } }), post: send("POST"), patch: send("PATCH"), put: send("PUT") };
}

const page = async (path) => (await (await fetch(`${BASE}${path}`)).text()).replace(/<!-- -->/g, "");
const NAME = `Quinn Drive${run}`;
const INPUT = {
  displayName: NAME,
  roles: ["MATE", "COOK"],
  homePort: "Miami, FL",
  regions: ["Broward"],
  yearsExperience: 6,
  fisheries: ["sailfish"],
  vesselExperience: ["express"],
  dayRateUsd: 410,
  tournamentRateUsd: 700,
  bio: "Synthetic listing for the end-to-end drive.",
};

const CREW = mk("crew");
const BOAT = mk("boat");
let listingId = null;

try {
  const crew = await signUp(CREW, "CREW");
  const boat = await signUp(BOAT, "BOAT");

  // ---------- signed-out and wrong-side guards ----------
  let r = await fetch(`${BASE}/api/listing`);
  check("signed out: GET /api/listing is 401", r.status === 401, `status ${r.status}`);
  r = await boat.post("/api/listing", INPUT);
  check("boat account cannot create a listing", r.status === 403, `status ${r.status}`);

  // ---------- create ----------
  r = await crew.get("/api/listing");
  check("crew with no listing: 404", r.status === 404, `status ${r.status}`);
  r = await crew.post("/api/listing", { ...INPUT, dayRateUsd: 0, homePort: "12 Dock St" });
  let j = await r.json();
  check("bad input: 400 with a message per field", r.status === 400 && !!j.fields?.dayRateUsd && !!j.fields?.homePort,
    Object.keys(j.fields ?? {}).join(", "));
  r = await crew.post("/api/listing", { ...INPUT, published: true, verified: true, ownerUserId: "someone-else" });
  j = await r.json();
  listingId = j.listing?.id ?? null;
  check("create: 201, unpublished, not on the board", r.status === 201 && j.listing?.published === false && j.listing?.onBoard === false,
    `status ${r.status}`);
  const row = listingId ? await prisma.crewListing.findUnique({ where: { id: listingId } }) : null;
  const crewUser = await prisma.user.findUnique({ where: { email: CREW.email } });
  check("create: the owner is the session user, whatever the body said", row?.ownerUserId === crewUser.id);
  check("create: the claim row exists, so bookings and documents attach",
    !!(await prisma.crewProfileClaim.findUnique({ where: { profileId: listingId ?? "" } })));
  r = await crew.post("/api/listing", INPUT);
  check("second create is refused: 409", r.status === 409, `status ${r.status}`);
  r = await crew.get("/api/me");
  check("/api/me names the listing as the profile this account drives", (await r.json()).claimedProfileId === listingId);

  // ---------- edit ----------
  r = await crew.patch("/api/listing", { ...INPUT, dayRateUsd: 425, tournamentRateUsd: undefined, bio: "Edited." });
  j = await r.json();
  check("edit: new rate saved exactly as entered; blank optional rate cleared",
    r.status === 200 && j.listing?.dayRateUsd === 425 && j.listing?.tournamentRateUsd === null && j.listing?.bio === "Edited.");

  // ---------- availability ----------
  r = await crew.put("/api/listing/availability", { openDates: [plus(3), plus(1), plus(2), plus(1), plus(-2), plus(200), "nope"] });
  j = await r.json();
  check("availability: stored sorted and unique; past, too-far and junk days dropped",
    r.status === 200 && JSON.stringify(j.listing?.openDates) === JSON.stringify([plus(1), plus(2), plus(3)]),
    JSON.stringify(j.listing?.openDates));

  // ---------- not public until published ----------
  check("unpublished: not on the directory", !(await page("/directory")).includes(NAME));
  check("unpublished: no public page", (await fetch(`${BASE}/crew/${listingId}`)).status === 404);
  r = await boat.post("/api/bookings", { crewProfileId: listingId, tripType: "FULL_DAY", startDate: plus(1), days: 1, piAttested: true });
  j = await r.json().catch(() => ({}));
  check("unpublished: a booking request is refused", r.status === 400 && /isn't taking requests/.test(j.error ?? ""), `${r.status} ${j.error ?? ""}`);

  // ---------- publish ----------
  r = await crew.post("/api/listing/publish", { published: "yes" });
  check("publish: needs a real boolean", r.status === 400, `status ${r.status}`);
  r = await crew.post("/api/listing/publish", { published: true });
  j = await r.json();
  check("publish: on the board", r.status === 200 && j.listing?.onBoard === true);
  const dir = await page("/directory");
  check("published: on the directory, ahead of the seed rows", dir.includes(NAME) && dir.indexOf(NAME) < dir.indexOf("Mack Whitcombe"));
  check("published: date filter finds it on an open day and not on a closed one",
    (await page(`/directory?date=${plus(2)}`)).includes(NAME) && !(await page(`/directory?date=${plus(9)}`)).includes(NAME));
  const profile = await page(`/crew/${listingId}`);
  check("published: profile page shows the name and the crew-set rate, not labelled synthetic",
    profile.includes(NAME) && profile.includes("$425") && !profile.includes("SYNTHETIC PROFILE"));

  // ---------- booked days ----------
  r = await boat.post("/api/bookings", { crewProfileId: listingId, tripType: "FULL_DAY", startDate: plus(2), days: 1, piAttested: true });
  j = await r.json().catch(() => ({}));
  const bookingId = j.id;
  check("boat sends a request to the real listing", r.status === 201 && !!bookingId, `status ${r.status} ${j.error ?? ""}`);
  r = await crew.get("/api/listing");
  check("a bare request does not hold the day", !(await r.json()).listing.bookedDates.includes(plus(2)));
  r = await crew.post(`/api/bookings/${bookingId}/event`, { event: "CREW_ACCEPT" });
  check("crew accepts the request", r.status === 200, `status ${r.status}`);
  r = await crew.get("/api/listing");
  j = await r.json();
  check("accepted booking shows as a booked day on the owner's calendar", j.listing.bookedDates.includes(plus(2)), JSON.stringify(j.listing.bookedDates));
  check("date filter no longer offers the booked day", !(await page(`/directory?date=${plus(2)}`)).includes(NAME));
  r = await boat.get(`/api/bookings/${bookingId}`);
  j = await r.json();
  check("the boat's booking names the listing", j.booking?.counterpartyName === NAME, j.booking?.counterpartyName);
  r = await boat.post(`/api/bookings/${bookingId}/event`, { event: "CANCEL_BOAT" });
  check("boat cancels; the day is free again", r.status === 200 && (await page(`/directory?date=${plus(2)}`)).includes(NAME), `status ${r.status}`);

  // ---------- mobile feed (30s cache) ----------
  await new Promise((res) => setTimeout(res, 31_000));
  const feed = await (await fetch(`${BASE}/api/board`)).json();
  const mine = feed.profiles.find((p) => p.id === listingId);
  check("mobile feed carries the listing first, not synthetic", feed.profiles[0]?.id === listingId && mine?.synthetic === false);
  check("mobile feed has no owner or switch fields",
    !!mine && !["ownerUserId", "published", "openDates", "takenDown", "unlistedByAdminAt"].some((k) => k in mine));

  // ---------- admin route stays hidden ----------
  r = await crew.post(`/api/admin/listings/${listingId}/takedown`, { takenDown: true });
  check("take-down route answers 404 to a non-admin", r.status === 404, `status ${r.status}`);
  check("...and changed nothing", (await prisma.crewListing.findUnique({ where: { id: listingId } }))?.unlistedByAdminAt === null);

  // ---------- unpublish ----------
  r = await crew.post("/api/listing/publish", { published: false });
  check("unpublish: off the directory and no public page",
    r.status === 200 && !(await page("/directory")).includes(NAME) && (await fetch(`${BASE}/crew/${listingId}`)).status === 404);
  r = await boat.get(`/api/bookings/${bookingId}`);
  check("the boat can still open its booking for an unpublished listing", r.status === 200 && (await r.json()).booking?.counterpartyName === NAME);
} catch (err) {
  check(`drive aborted: ${err.message}`, false);
} finally {
  const users = await prisma.user.findMany({ where: { email: { in: [CREW.email, BOAT.email] } }, select: { id: true } });
  const ids = users.map((u) => u.id);
  if (listingId) await prisma.booking.deleteMany({ where: { crewProfileId: listingId } });
  await prisma.crewProfileClaim.deleteMany({ where: { userId: { in: ids } } });
  await prisma.crewListing.deleteMany({ where: { ownerUserId: { in: ids } } });
  await prisma.user.deleteMany({ where: { id: { in: ids } } });
  await prisma.$disconnect();
}
const passed = results.filter(Boolean).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
