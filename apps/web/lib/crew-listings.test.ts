import { beforeEach, describe, expect, it, vi } from "vitest";
import { LISTING_PORTS } from "@deckbook/types";

/* SOW v2 Addendum 1 (spec 2026-11-29). Seam: prisma only. Validation, the derived
   availability and the public projection run for real. */

const seams = vi.hoisted(() => {
  const tx = {
    crewListing: { create: vi.fn() },
    crewProfileClaim: { create: vi.fn() },
  };
  return {
    tx,
    prisma: {
      crewListing: { findUnique: vi.fn(), update: vi.fn(), findMany: vi.fn() },
      crewProfileClaim: { findUnique: vi.fn() },
      booking: { findMany: vi.fn() },
      user: { findMany: vi.fn() },
      $transaction: vi.fn(async (fn: (t: typeof tx) => Promise<unknown>) => fn(tx)),
    },
  };
});

vi.mock("server-only", () => ({}));
vi.mock("@deckbook/db", () => ({ prisma: seams.prisma }));

import {
  adminListingRows,
  adminSetTakedown,
  createListing,
  derivedAvailability,
  isPublicListing,
  ownListingView,
  setOpenDates,
  setPublished,
  toBoardProfile,
  updateListing,
} from "./crew-listings";

const CREW = { id: "u-crew", accountType: "CREW" };
const BOAT = { id: "u-boat", accountType: "BOAT" };
const input = { displayName: "Sam Rivera", roles: ["MATE"], homePort: LISTING_PORTS[0], dayRateUsd: 350 };
const row = (over: Record<string, unknown> = {}) => ({
  id: "p-1",
  ownerUserId: "u-crew",
  displayName: "Sam Rivera",
  roles: ["MATE"],
  homePort: LISTING_PORTS[0],
  regions: [],
  yearsExperience: 4,
  fisheries: [],
  vesselExperience: [],
  dayRateUsd: 350,
  halfDayRateUsd: null,
  tournamentRateUsd: 900,
  bio: "",
  openDates: [],
  published: true,
  unlistedByAdminAt: null,
  createdAt: new Date("2026-12-01T00:00:00Z"),
  updatedAt: new Date("2026-12-01T00:00:00Z"),
  ...over,
});

beforeEach(() => {
  vi.clearAllMocks();
  seams.prisma.crewProfileClaim.findUnique.mockResolvedValue(null);
  seams.prisma.crewListing.findUnique.mockResolvedValue(null);
  seams.prisma.booking.findMany.mockResolvedValue([]);
  seams.prisma.crewListing.update.mockImplementation(async ({ data }) => row(data));
  seams.prisma.$transaction.mockImplementation(async (fn) => fn(seams.tx));
  seams.tx.crewListing.create.mockImplementation(async ({ data }) => row(data));
  seams.tx.crewProfileClaim.create.mockResolvedValue({});
});

describe("createListing", () => {
  it("refuses boat accounts", async () => {
    const r = await createListing(BOAT, input);
    expect(r).toMatchObject({ status: 403 });
    expect(seams.prisma.$transaction).not.toHaveBeenCalled();
  });

  it("returns field errors for bad input and writes nothing", async () => {
    const r = await createListing(CREW, { ...input, dayRateUsd: 0 });
    expect(r).toMatchObject({ status: 400, fields: { dayRateUsd: expect.any(String) } });
    expect(seams.prisma.$transaction).not.toHaveBeenCalled();
  });

  it("refuses an account that already drives a profile", async () => {
    seams.prisma.crewProfileClaim.findUnique.mockResolvedValue({ profileId: "seed-1", userId: "u-crew" });
    const r = await createListing(CREW, input);
    expect(r).toMatchObject({ status: 409 });
    expect(seams.prisma.$transaction).not.toHaveBeenCalled();
  });

  it("creates the listing and its claim together, unpublished, with a fresh uuid", async () => {
    const r = await createListing(CREW, { ...input, published: true, ownerUserId: "someone-else" });
    if ("error" in r) throw new Error(r.error);
    const created = seams.tx.crewListing.create.mock.calls[0][0].data;
    expect(created.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(created.ownerUserId).toBe("u-crew");
    expect(created.published).toBe(false);
    expect(created.dayRateUsd).toBe(350);
    expect(seams.tx.crewProfileClaim.create).toHaveBeenCalledWith({
      data: { profileId: created.id, userId: "u-crew" },
    });
  });

  it("maps a uniqueness race to 409", async () => {
    seams.prisma.$transaction.mockRejectedValue(Object.assign(new Error("dup"), { code: "P2002" }));
    expect(await createListing(CREW, input)).toMatchObject({ status: 409 });
  });
});

describe("updateListing", () => {
  it("404s when the account has no listing", async () => {
    expect(await updateListing(CREW, input)).toMatchObject({ status: 404 });
  });

  it("updates only listing fields — never owner, published or take-down state", async () => {
    seams.prisma.crewListing.findUnique.mockResolvedValue(row());
    const r = await updateListing(CREW, { ...input, dayRateUsd: 425, published: false, unlistedByAdminAt: null });
    if ("error" in r) throw new Error(r.error);
    const { where, data } = seams.prisma.crewListing.update.mock.calls[0][0];
    expect(where).toEqual({ ownerUserId: "u-crew" });
    expect(data.dayRateUsd).toBe(425);
    for (const key of ["published", "unlistedByAdminAt", "ownerUserId", "id", "openDates"]) {
      expect(key in data, key).toBe(false);
    }
  });

  it("clears an optional rate that was left blank", async () => {
    seams.prisma.crewListing.findUnique.mockResolvedValue(row());
    await updateListing(CREW, input);
    const { data } = seams.prisma.crewListing.update.mock.calls[0][0];
    expect(data.halfDayRateUsd).toBeNull();
    expect(data.tournamentRateUsd).toBeNull();
  });
});

describe("setPublished / setOpenDates", () => {
  it("publishes and takes down the caller's own listing", async () => {
    seams.prisma.crewListing.findUnique.mockResolvedValue(row({ published: false }));
    await setPublished(CREW, true);
    expect(seams.prisma.crewListing.update.mock.calls[0][0]).toEqual({
      where: { ownerUserId: "u-crew" },
      data: { published: true },
    });
  });

  it("a crew member cannot clear an admin take-down by publishing", async () => {
    seams.prisma.crewListing.findUnique.mockResolvedValue(row({ unlistedByAdminAt: new Date() }));
    await setPublished(CREW, true);
    const { data } = seams.prisma.crewListing.update.mock.calls[0][0];
    expect("unlistedByAdminAt" in data).toBe(false);
  });

  it("stores only normalized open days", async () => {
    seams.prisma.crewListing.findUnique.mockResolvedValue(row());
    await setOpenDates(CREW, ["2026-12-05", "2026-11-01", "nope", "2026-12-05"], "2026-12-01");
    expect(seams.prisma.crewListing.update.mock.calls[0][0].data).toEqual({ openDates: ["2026-12-05"] });
  });

  it("404s without a listing", async () => {
    expect(await setPublished(CREW, true)).toMatchObject({ status: 404 });
    expect(await setOpenDates(CREW, [], "2026-12-01")).toMatchObject({ status: 404 });
  });
});

describe("adminSetTakedown", () => {
  it("stamps and clears the take-down without touching the crew's own publish choice", async () => {
    seams.prisma.crewListing.findUnique.mockResolvedValue(row());
    await adminSetTakedown("p-1", true);
    let call = seams.prisma.crewListing.update.mock.calls[0][0];
    expect(call.where).toEqual({ id: "p-1" });
    expect(call.data.unlistedByAdminAt).toBeInstanceOf(Date);
    expect("published" in call.data).toBe(false);
    await adminSetTakedown("p-1", false);
    call = seams.prisma.crewListing.update.mock.calls[1][0];
    expect(call.data).toEqual({ unlistedByAdminAt: null });
  });
  it("404s for an unknown listing", async () => {
    expect(await adminSetTakedown("nope", true)).toMatchObject({ status: 404 });
  });
});

describe("isPublicListing", () => {
  it("needs the crew's publish AND no admin take-down", () => {
    expect(isPublicListing(row())).toBe(true);
    expect(isPublicListing(row({ published: false }))).toBe(false);
    expect(isPublicListing(row({ unlistedByAdminAt: new Date() }))).toBe(false);
  });
});

describe("derivedAvailability", () => {
  const today = "2026-12-01";
  const booking = (state: string, dates: string[]) => ({ state, dates });

  it("open days are open; days covered by a live booking are booked; the rest are absent", () => {
    const out = derivedAvailability(
      ["2026-12-02", "2026-12-03", "2026-12-04"],
      [booking("ACCEPTED", ["2026-12-03"]), booking("ESCROW_FUNDED", ["2026-12-10"])],
      today,
    );
    expect(out).toEqual([
      { date: "2026-12-02", status: "OPEN" },
      { date: "2026-12-03", status: "BOOKED" },
      { date: "2026-12-04", status: "OPEN" },
      { date: "2026-12-10", status: "BOOKED" },
    ]);
  });

  it("cancelled bookings free the day; a bare request does not hold it", () => {
    const out = derivedAvailability(
      ["2026-12-02", "2026-12-03"],
      [booking("CANCELLED_WEATHER", ["2026-12-02"]), booking("REQUESTED", ["2026-12-03"])],
      today,
    );
    expect(out).toEqual([
      { date: "2026-12-02", status: "OPEN" },
      { date: "2026-12-03", status: "OPEN" },
    ]);
  });

  it("drops days before today", () => {
    expect(derivedAvailability(["2026-11-30"], [booking("ACCEPTED", ["2026-11-29"])], today)).toEqual([]);
  });
});

describe("toBoardProfile", () => {
  it("projects a listing to the board shape with derived availability and trips", () => {
    const p = toBoardProfile(
      row({ openDates: ["2026-12-02"] }),
      [
        { state: "PAID_OUT", dates: ["2026-11-20"] },
        { state: "PAID_OUT", dates: ["2026-11-21"] },
        { state: "ACCEPTED", dates: ["2026-12-05"] },
      ],
      "2026-12-01",
    );
    expect(p).toMatchObject({
      id: "p-1",
      displayName: "Sam Rivera",
      dayRateUsd: 350,
      tournamentRateUsd: 900,
      credentials: [],
      stats: { tripsCompleted: 2 },
      synthetic: false,
    });
    expect("halfDayRateUsd" in p).toBe(false);
    expect(p.availability).toEqual([
      { date: "2026-12-02", status: "OPEN" },
      { date: "2026-12-05", status: "BOOKED" },
    ]);
    for (const key of ["ownerUserId", "published", "unlistedByAdminAt", "openDates"]) {
      expect(key in p, key).toBe(false);
    }
  });
});

describe("ownListingView — what the owner's screens load", () => {
  it("is null without a listing", async () => {
    expect(await ownListingView("u-crew", "2026-12-01")).toBeNull();
  });

  it("carries the editable fields, the crew's own switches and their calendar", async () => {
    seams.prisma.crewListing.findUnique.mockResolvedValue(
      row({ openDates: ["2026-11-20", "2026-12-02", "2026-12-03"], published: false }),
    );
    seams.prisma.booking.findMany.mockResolvedValue([
      { state: "ACCEPTED", dates: ["2026-12-03"] },
      { state: "CANCELLED_BOAT", dates: ["2026-12-04"] },
    ]);
    const v = await ownListingView("u-crew", "2026-12-01");
    expect(v).toMatchObject({
      id: "p-1",
      displayName: "Sam Rivera",
      dayRateUsd: 350,
      halfDayRateUsd: null,
      tournamentRateUsd: 900,
      published: false,
      takenDown: false,
      onBoard: false,
      openDates: ["2026-12-02", "2026-12-03"], // past days dropped
      bookedDates: ["2026-12-03"],
    });
    expect(seams.prisma.booking.findMany).toHaveBeenCalledWith({
      where: { crewProfileId: "p-1" },
      select: { state: true, dates: true },
    });
  });

  it("says when an admin has taken the listing down, without the timestamp or owner id", async () => {
    seams.prisma.crewListing.findUnique.mockResolvedValue(row({ unlistedByAdminAt: new Date() }));
    const v = (await ownListingView("u-crew", "2026-12-01")) as Record<string, unknown>;
    expect(v.takenDown).toBe(true);
    expect(v.onBoard).toBe(false);
    for (const key of ["unlistedByAdminAt", "ownerUserId", "createdAt", "updatedAt"]) {
      expect(key in v, key).toBe(false);
    }
  });
});

describe("adminListingRows — what the admin listings page shows", () => {
  it("lists every listing oldest first with its state and owner email, and nothing that ranks", async () => {
    seams.prisma.crewListing.findMany.mockResolvedValue([
      row({ id: "p-1", ownerUserId: "u-1" }),
      row({ id: "p-2", ownerUserId: "u-2", displayName: "Lee Park", published: false }),
      row({ id: "p-3", ownerUserId: "u-3", displayName: "Ana Diaz", unlistedByAdminAt: new Date("2026-12-02T00:00:00Z") }),
    ]);
    seams.prisma.user.findMany.mockResolvedValue([
      { id: "u-1", email: "sam@example.test" },
      { id: "u-2", email: "lee@example.test" },
    ]);
    const rows = await adminListingRows();
    expect(seams.prisma.crewListing.findMany).toHaveBeenCalledWith({ orderBy: { createdAt: "asc" } });
    expect(rows.map((r) => [r.id, r.state, r.ownerEmail])).toEqual([
      ["p-1", "ON_BOARD", "sam@example.test"],
      ["p-2", "OFF_BY_OWNER", "lee@example.test"],
      ["p-3", "TAKEN_DOWN", null], // owner row missing: shown, never crashes
    ]);
    expect(Object.keys(rows[0]).sort()).toEqual(
      ["createdAt", "displayName", "homePort", "id", "ownerEmail", "roles", "state", "takenDownAt"].sort(),
    );
    expect(rows[2].takenDownAt).toEqual(new Date("2026-12-02T00:00:00Z"));
  });

  it("makes no user query when there are no listings", async () => {
    seams.prisma.crewListing.findMany.mockResolvedValue([]);
    expect(await adminListingRows()).toEqual([]);
    expect(seams.prisma.user.findMany).not.toHaveBeenCalled();
  });
});
