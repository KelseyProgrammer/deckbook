import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/* The one place that knows where profiles come from (spec 2026-11-29). Seam: prisma.
   The seed file, the calendar roll and the listing projection run for real. */

const seams = vi.hoisted(() => ({
  prisma: {
    crewListing: { findMany: vi.fn(), findUnique: vi.fn() },
    booking: { findMany: vi.fn() },
  },
}));

vi.mock("server-only", () => ({}));
vi.mock("@deckbook/db", () => ({ prisma: seams.prisma }));

import { getProfile, listBoardProfiles, seedListingsOn } from "./crew-registry";

const SEED_ID = "00000000-0000-4000-8000-000000000001";
const listing = (over: Record<string, unknown> = {}) => ({
  id: "real-1",
  ownerUserId: "u-1",
  displayName: "Sam Rivera",
  roles: ["MATE"],
  homePort: "Miami, FL",
  regions: [],
  yearsExperience: 4,
  fisheries: [],
  vesselExperience: [],
  dayRateUsd: 350,
  halfDayRateUsd: null,
  tournamentRateUsd: null,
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
  vi.stubEnv("DECKBOOK_SEED_LISTINGS", "");
  seams.prisma.crewListing.findMany.mockResolvedValue([]);
  seams.prisma.crewListing.findUnique.mockResolvedValue(null);
  seams.prisma.booking.findMany.mockResolvedValue([]);
});
afterEach(() => vi.unstubAllEnvs());

describe("seedListingsOn", () => {
  it("is on unless switched off", () => {
    expect(seedListingsOn()).toBe(true);
    vi.stubEnv("DECKBOOK_SEED_LISTINGS", "off");
    expect(seedListingsOn()).toBe(false);
  });
});

describe("listBoardProfiles", () => {
  it("serves the synthetic board, labelled per profile, when there are no real listings", async () => {
    const board = await listBoardProfiles("2026-12-01");
    expect(board).toHaveLength(25);
    expect(board.every((p) => p.synthetic === true)).toBe(true);
    // rolled to the given day
    expect(board.flatMap((p) => p.availability.map((a) => a.date)).sort()[0]).toBe("2026-12-01");
  });

  it("puts real listings first, oldest first, and asks only for public ones", async () => {
    seams.prisma.crewListing.findMany.mockResolvedValue([
      listing({ id: "real-1" }),
      listing({ id: "real-2", displayName: "Lee Park", createdAt: new Date("2026-12-02T00:00:00Z") }),
    ]);
    const board = await listBoardProfiles("2026-12-01");
    expect(board.slice(0, 2).map((p) => p.id)).toEqual(["real-1", "real-2"]);
    expect(board[0].synthetic).toBe(false);
    expect(board).toHaveLength(27);
    expect(seams.prisma.crewListing.findMany).toHaveBeenCalledWith({
      where: { published: true, unlistedByAdminAt: null },
      orderBy: { createdAt: "asc" },
    });
  });

  it("derives each real listing's availability from its own bookings", async () => {
    seams.prisma.crewListing.findMany.mockResolvedValue([
      listing({ id: "real-1", openDates: ["2026-12-02", "2026-12-03"] }),
      listing({ id: "real-2", openDates: ["2026-12-03"] }),
    ]);
    seams.prisma.booking.findMany.mockResolvedValue([
      { crewProfileId: "real-1", state: "ACCEPTED", dates: ["2026-12-03"] },
    ]);
    const board = await listBoardProfiles("2026-12-01");
    expect(board[0].availability).toEqual([
      { date: "2026-12-02", status: "OPEN" },
      { date: "2026-12-03", status: "BOOKED" },
    ]);
    expect(board[1].availability).toEqual([{ date: "2026-12-03", status: "OPEN" }]);
  });

  it("serves only real listings once seed listings are switched off", async () => {
    vi.stubEnv("DECKBOOK_SEED_LISTINGS", "off");
    expect(await listBoardProfiles("2026-12-01")).toEqual([]);
    seams.prisma.crewListing.findMany.mockResolvedValue([listing()]);
    const board = await listBoardProfiles("2026-12-01");
    expect(board.map((p) => p.id)).toEqual(["real-1"]);
  });
});

describe("getProfile", () => {
  it("finds a seed profile while seed listings are on, bookable", async () => {
    const p = await getProfile(SEED_ID, "2026-12-01");
    expect(p).toMatchObject({ id: SEED_ID, synthetic: true, bookable: true });
    expect(seams.prisma.crewListing.findUnique).not.toHaveBeenCalled();
  });

  it("does not find seed profiles once they are switched off", async () => {
    vi.stubEnv("DECKBOOK_SEED_LISTINGS", "off");
    expect(await getProfile(SEED_ID, "2026-12-01")).toBeNull();
  });

  it("finds a real listing in any state, and says whether it is bookable", async () => {
    seams.prisma.crewListing.findUnique.mockResolvedValue(listing());
    expect(await getProfile("real-1", "2026-12-01")).toMatchObject({ id: "real-1", bookable: true, synthetic: false });
    seams.prisma.crewListing.findUnique.mockResolvedValue(listing({ published: false }));
    expect(await getProfile("real-1", "2026-12-01")).toMatchObject({ bookable: false });
    seams.prisma.crewListing.findUnique.mockResolvedValue(listing({ unlistedByAdminAt: new Date() }));
    expect(await getProfile("real-1", "2026-12-01")).toMatchObject({ bookable: false });
  });

  it("returns null for an unknown id", async () => {
    expect(await getProfile("nope", "2026-12-01")).toBeNull();
  });
});
