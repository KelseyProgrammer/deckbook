import { beforeEach, describe, expect, it, vi } from "vitest";

/* Listing API (SOW v2 Addendum 1). The routes are thin: session gate, body parse,
   status mapping. Every rule lives in lib/crew-listings.ts, mocked here. */

const seams = vi.hoisted(() => ({
  getSession: vi.fn(),
  createListing: vi.fn(),
  updateListing: vi.fn(),
  setPublished: vi.fn(),
  setOpenDates: vi.fn(),
  ownListingView: vi.fn(),
  claimedProfileId: vi.fn(),
}));
vi.mock("../../../lib/bookings", () => ({ claimedProfileId: seams.claimedProfileId }));
vi.mock("../../../lib/auth", () => ({ auth: { api: { getSession: seams.getSession } } }));
vi.mock("../../../lib/crew-listings", () => ({
  createListing: seams.createListing,
  updateListing: seams.updateListing,
  setPublished: seams.setPublished,
  setOpenDates: seams.setOpenDates,
  ownListingView: seams.ownListingView,
}));
vi.mock("../../../lib/rolling-availability", () => ({ todayInFishery: () => "2026-12-01" }));
vi.mock("next/headers", () => ({ headers: vi.fn(async () => new Headers()) }));

import { GET, PATCH, POST } from "./route";
import { POST as PUBLISH } from "./publish/route";
import { PUT as AVAILABILITY } from "./availability/route";

const CREW = { id: "u1", accountType: "CREW" };
const VIEW = { id: "p-1", displayName: "Sam Rivera", published: false };
const req = (method: string, body?: unknown, raw?: string) =>
  new Request("http://localhost/api/listing", {
    method,
    headers: { "content-type": "application/json" },
    body: raw ?? (body === undefined ? undefined : JSON.stringify(body)),
  });

beforeEach(() => {
  vi.clearAllMocks();
  seams.getSession.mockResolvedValue({ user: CREW });
  seams.ownListingView.mockResolvedValue(VIEW);
  seams.claimedProfileId.mockResolvedValue(null);
  for (const fn of [seams.createListing, seams.updateListing, seams.setPublished, seams.setOpenDates]) {
    fn.mockResolvedValue({ listing: { id: "p-1" } });
  }
});

describe("signed out", () => {
  it("every listing route answers 401 and calls nothing", async () => {
    seams.getSession.mockResolvedValue(null);
    const responses = await Promise.all([
      GET(),
      POST(req("POST", {})),
      PATCH(req("PATCH", {})),
      PUBLISH(req("POST", { published: true })),
      AVAILABILITY(req("PUT", { openDates: [] })),
    ]);
    expect(responses.map((r) => r.status)).toEqual([401, 401, 401, 401, 401]);
    expect(seams.createListing).not.toHaveBeenCalled();
    expect(seams.ownListingView).not.toHaveBeenCalled();
  });
});

describe("GET /api/listing", () => {
  it("returns the caller's own listing, uncached", async () => {
    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ listing: VIEW });
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(seams.ownListingView).toHaveBeenCalledWith("u1", "2026-12-01");
  });
  it("404 when the caller has none", async () => {
    seams.ownListingView.mockResolvedValue(null);
    const res = await GET();
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "You don't have a listing yet." });
    expect(seams.claimedProfileId).toHaveBeenCalledWith("u1");
  });
  it("404 with a reason when the account drives a sample profile, so the app can say so", async () => {
    seams.ownListingView.mockResolvedValue(null);
    seams.claimedProfileId.mockResolvedValue("seed-7");
    const res = await GET();
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({
      error: "This account drives a sample profile.",
      reason: "SAMPLE_PROFILE",
    });
    expect(res.headers.get("cache-control")).toBe("no-store");
  });
});

describe("POST /api/listing", () => {
  it("creates with the session user — never an id from the body", async () => {
    const body = { displayName: "Sam Rivera", ownerUserId: "someone-else" };
    const res = await POST(req("POST", body));
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ listing: VIEW });
    expect(seams.createListing).toHaveBeenCalledWith(CREW, body);
  });
  it("passes the service's status, message and field errors through", async () => {
    seams.createListing.mockResolvedValue({ error: "Check the highlighted fields.", status: 400, fields: { dayRateUsd: "x" } });
    const res = await POST(req("POST", {}));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "Check the highlighted fields.", fields: { dayRateUsd: "x" } });
    seams.createListing.mockResolvedValue({ error: "You already drive a profile.", status: 409 });
    expect((await POST(req("POST", {}))).status).toBe(409);
  });
  it("400 on a body that is not JSON", async () => {
    const res = await POST(req("POST", undefined, "{nope"));
    expect(res.status).toBe(400);
    expect(seams.createListing).not.toHaveBeenCalled();
  });
});

describe("PATCH /api/listing", () => {
  it("updates and returns the fresh owner view", async () => {
    const res = await PATCH(req("PATCH", { displayName: "Sam R" }));
    expect(res.status).toBe(200);
    expect(seams.updateListing).toHaveBeenCalledWith(CREW, { displayName: "Sam R" });
    expect(await res.json()).toEqual({ listing: VIEW });
  });
  it("404 when there is nothing to update", async () => {
    seams.updateListing.mockResolvedValue({ error: "You don't have a listing yet.", status: 404 });
    expect((await PATCH(req("PATCH", {}))).status).toBe(404);
  });
});

describe("POST /api/listing/publish", () => {
  it("takes a real boolean only", async () => {
    expect((await PUBLISH(req("POST", { published: true }))).status).toBe(200);
    expect(seams.setPublished).toHaveBeenCalledWith(CREW, true);
    expect((await PUBLISH(req("POST", { published: "yes" }))).status).toBe(400);
    expect((await PUBLISH(req("POST", {}))).status).toBe(400);
    expect(seams.setPublished).toHaveBeenCalledTimes(1);
  });
});

describe("PUT /api/listing/availability", () => {
  it("hands the dates and the fishery's today to the service", async () => {
    const res = await AVAILABILITY(req("PUT", { openDates: ["2026-12-05"] }));
    expect(res.status).toBe(200);
    expect(seams.setOpenDates).toHaveBeenCalledWith(CREW, ["2026-12-05"], "2026-12-01");
  });
  it("400 when openDates is not a list", async () => {
    expect((await AVAILABILITY(req("PUT", { openDates: "2026-12-05" }))).status).toBe(400);
    expect(seams.setOpenDates).not.toHaveBeenCalled();
  });
});
