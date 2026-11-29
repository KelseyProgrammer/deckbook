import "server-only";
import type { CrewCardData } from "@deckbook/ui";
import { prisma } from "@deckbook/db";
import seed from "../data/seed-crew.json";
import { isPublicListing, toBoardProfile } from "./crew-listings";
import { rollAvailability, seedWindowStart, todayInFishery } from "./rolling-availability";

/* The ONE place that knows where crew profiles come from (SOW v2 Addendum 1).
   Two sources, one shape:
   - real listings crew created themselves (crew_listing), and
   - the synthetic seed registry, while it is switched on.
   Everything that shows or books a profile reads through here — the board, the
   mobile feed, profile pages, the booking flow, the admin screens.
   Order (M-2/P-4): real listings by creation time, then the seed in file order.
   The same for every viewer; nothing here scores, ranks or reorders. */

/** Board/profile shape. Wider than CrewCardData — profile pages render more. The
    never-rendered seed fields (avgRating, responseRate, photoRefs) are typed so
    board-data's public allowlist can see them and keep them off the wire (P-4). */
export type RegistryProfile = {
  id: string;
  displayName: string;
  roles: string[];
  homePort: string;
  regions: string[];
  yearsExperience: number;
  fisheries: string[];
  vesselExperience: string[];
  dayRateUsd: number;
  halfDayRateUsd?: number;
  tournamentRateUsd?: number;
  bio: string;
  photoRefs?: string[];
  credentials: CrewCardData["credentials"];
  availability: CrewCardData["availability"];
  stats: { tripsCompleted: number; avgRating?: number; responseRate?: number };
  /** True for seed-registry profiles — labelled as such wherever they render (G-1). */
  synthetic: boolean;
  /** Can a boat send this profile a request right now? */
  bookable: boolean;
};

/** Synthetic seed listings are served until this is switched off at cutover (B3):
    DECKBOOK_SEED_LISTINGS=off. No code change, no file to delete. */
export function seedListingsOn(): boolean {
  return process.env.DECKBOOK_SEED_LISTINGS !== "off";
}

type SeedShape = Omit<RegistryProfile, "synthetic" | "bookable">;
const seedProfiles = (seed as unknown as { profiles: SeedShape[] }).profiles;

function seedBoard(today: string): RegistryProfile[] {
  if (!seedListingsOn()) return [];
  return rollAvailability(seedProfiles, today, seedWindowStart).map((p) => ({
    ...p,
    synthetic: true,
    bookable: true,
  }));
}

/** Ids of the seed registry (for the demo claim route only). Empty when switched off. */
export function seedProfileIds(): Set<string> {
  return new Set(seedListingsOn() ? seedProfiles.map((p) => p.id) : []);
}

const bookingDays = { crewProfileId: true, state: true, dates: true } as const;

/** Everything on the public board. */
export async function listBoardProfiles(today: string = todayInFishery()): Promise<RegistryProfile[]> {
  const listings = await prisma.crewListing.findMany({
    where: { published: true, unlistedByAdminAt: null },
    orderBy: { createdAt: "asc" },
  });
  const bookings = listings.length
    ? await prisma.booking.findMany({
        where: { crewProfileId: { in: listings.map((l) => l.id) } },
        select: bookingDays,
      })
    : [];
  const real = listings.map((l) => ({
    ...toBoardProfile(l, bookings.filter((b) => b.crewProfileId === l.id), today),
    bookable: true,
  }));
  return [...real, ...seedBoard(today)];
}

/** One profile by id, in ANY state — for the parties to its bookings, the owner and
    admins. Public pages must also check `bookable`. */
export async function getProfile(id: string, today: string = todayInFishery()): Promise<RegistryProfile | null> {
  const fromSeed = seedBoard(today).find((p) => p.id === id);
  if (fromSeed) return fromSeed;
  const listing = await prisma.crewListing.findUnique({ where: { id } });
  if (!listing) return null;
  const bookings = await prisma.booking.findMany({ where: { crewProfileId: id }, select: bookingDays });
  return { ...toBoardProfile(listing, bookings, today), bookable: isPublicListing(listing) };
}
