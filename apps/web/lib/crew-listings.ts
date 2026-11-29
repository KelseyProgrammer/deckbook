import "server-only";
import { randomUUID } from "node:crypto";
import { prisma, type CrewListing } from "@deckbook/db";
import { CrewListingInput, listingInputErrors, normalizeOpenDates } from "@deckbook/types";

/* Crew-created listings (SOW v2 Addendum 1) — the ONE home for their rules, shared
   by the web actions and the JSON routes (pattern: credential-service.ts,
   booking-create.ts). A listing belongs to exactly one CREW account; its id is the
   profile id that bookings, credential documents and the claim row already use.
   M-2: rates are stored exactly as entered — nothing here sets, bounds, compares or
   suggests a price. M-2/P-4: nothing here scores or orders listings.
   V-1: nothing here can mark anything verified. */

export type ListingUser = { id: string; accountType?: string | null };

/** Narrow via `"error" in result` — apps/web is strict:false (see booking-create.ts). */
export type ListingResult =
  | { listing: CrewListing }
  | { error: string; status: 400 | 403 | 404 | 409; fields?: Record<string, string> };

const NO_LISTING = { error: "You don't have a listing yet.", status: 404 as const };
const ALREADY = { error: "You already drive a profile.", status: 409 as const };

/** The caller's own listing, or null. */
export function ownListing(userId: string): Promise<CrewListing | null> {
  return prisma.crewListing.findUnique({ where: { ownerUserId: userId } });
}

/** Validated listing fields as database columns — and nothing else a client sent. */
function columns(input: unknown) {
  const fields = listingInputErrors(input);
  if (fields) return { fields };
  const v = CrewListingInput.parse(input);
  return {
    data: {
      displayName: v.displayName,
      roles: v.roles,
      homePort: v.homePort,
      regions: v.regions,
      yearsExperience: v.yearsExperience,
      fisheries: v.fisheries,
      vesselExperience: v.vesselExperience,
      dayRateUsd: v.dayRateUsd,
      halfDayRateUsd: v.halfDayRateUsd ?? null, // blank clears a previously listed rate
      tournamentRateUsd: v.tournamentRateUsd ?? null,
      bio: v.bio,
    },
  };
}

const invalid = (fields: Record<string, string>) => ({
  error: "Check the highlighted fields.",
  status: 400 as const,
  fields,
});

/** Create the caller's listing (unpublished) and the claim row that makes them the
    crew party on its bookings — together or not at all. */
export async function createListing(user: ListingUser, input: unknown): Promise<ListingResult> {
  if (user.accountType !== "CREW") {
    return { error: "Only crew accounts can create a listing.", status: 403 };
  }
  const cols = columns(input);
  if ("fields" in cols) return invalid(cols.fields);

  const claim = await prisma.crewProfileClaim.findUnique({ where: { userId: user.id } });
  if (claim) return ALREADY;

  const id = randomUUID();
  try {
    const listing = await prisma.$transaction(async (tx) => {
      const created = await tx.crewListing.create({
        data: { id, ownerUserId: user.id, published: false, openDates: [], ...cols.data },
      });
      await tx.crewProfileClaim.create({ data: { profileId: id, userId: user.id } });
      return created;
    });
    return { listing };
  } catch (err) {
    // Two tabs racing: the unique owner/claim constraints decide, not the read above.
    if ((err as { code?: string }).code === "P2002") return ALREADY;
    throw err;
  }
}

export async function updateListing(user: ListingUser, input: unknown): Promise<ListingResult> {
  if (!(await ownListing(user.id))) return NO_LISTING;
  const cols = columns(input);
  if ("fields" in cols) return invalid(cols.fields);
  const listing = await prisma.crewListing.update({ where: { ownerUserId: user.id }, data: cols.data });
  return { listing };
}

/** The crew member's own switch. An admin take-down is separate state and stays in
    force until an admin clears it. */
export async function setPublished(user: ListingUser, published: boolean): Promise<ListingResult> {
  if (!(await ownListing(user.id))) return NO_LISTING;
  const listing = await prisma.crewListing.update({
    where: { ownerUserId: user.id },
    data: { published: Boolean(published) },
  });
  return { listing };
}

/** The crew member's own calendar (M-3): replaces the stored open days. */
export async function setOpenDates(user: ListingUser, dates: unknown, today: string): Promise<ListingResult> {
  if (!(await ownListing(user.id))) return NO_LISTING;
  const listing = await prisma.crewListing.update({
    where: { ownerUserId: user.id },
    data: { openDates: normalizeOpenDates(dates, today) },
  });
  return { listing };
}

/** Admin take-down / restore. The tool only — who uses it and when is the operator's
    decision. Callers gate on the admin allowlist. */
export async function adminSetTakedown(listingId: string, takenDown: boolean): Promise<ListingResult> {
  const existing = await prisma.crewListing.findUnique({ where: { id: listingId } });
  if (!existing) return { error: "No such listing.", status: 404 };
  const listing = await prisma.crewListing.update({
    where: { id: listingId },
    data: { unlistedByAdminAt: takenDown ? new Date() : null },
  });
  return { listing };
}

export type AdminListingRow = {
  id: string;
  displayName: string;
  homePort: string;
  roles: string[];
  ownerEmail: string | null;
  createdAt: Date;
  state: "ON_BOARD" | "OFF_BY_OWNER" | "TAKEN_DOWN";
  takenDownAt: Date | null;
};

/** Every listing for the admin page, oldest first — identity and state only. No
    counts, scores or activity figures that could be read as ranking crew (M-2/P-4).
    Callers gate on the admin allowlist. */
export async function adminListingRows(): Promise<AdminListingRow[]> {
  const listings = await prisma.crewListing.findMany({ orderBy: { createdAt: "asc" } });
  if (listings.length === 0) return [];
  const owners = await prisma.user.findMany({
    where: { id: { in: listings.map((l) => l.ownerUserId) } },
    select: { id: true, email: true },
  });
  const emailById = new Map(owners.map((u) => [u.id, u.email]));
  return listings.map((l) => ({
    id: l.id,
    displayName: l.displayName,
    homePort: l.homePort,
    roles: l.roles,
    ownerEmail: emailById.get(l.ownerUserId) ?? null,
    createdAt: l.createdAt,
    state: l.unlistedByAdminAt ? "TAKEN_DOWN" : l.published ? "ON_BOARD" : "OFF_BY_OWNER",
    takenDownAt: l.unlistedByAdminAt,
  }));
}

/** On the public board: published by the crew member and not taken down by an admin. */
export function isPublicListing(l: Pick<CrewListing, "published" | "unlistedByAdminAt">): boolean {
  return l.published && !l.unlistedByAdminAt;
}

type BookingDays = { state: string; dates: unknown };

/** The owner's own view of their listing: every editable field, their two switches
    and their calendar. Never the owner id or internal timestamps. */
export function toOwnerView(l: CrewListing, bookings: BookingDays[], today: string) {
  const availability = derivedAvailability(l.openDates, bookings, today);
  return {
    id: l.id,
    displayName: l.displayName,
    roles: l.roles,
    homePort: l.homePort,
    regions: l.regions,
    yearsExperience: l.yearsExperience,
    fisheries: l.fisheries,
    vesselExperience: l.vesselExperience,
    dayRateUsd: l.dayRateUsd,
    halfDayRateUsd: l.halfDayRateUsd,
    tournamentRateUsd: l.tournamentRateUsd,
    bio: l.bio,
    published: l.published,
    takenDown: l.unlistedByAdminAt !== null,
    onBoard: isPublicListing(l),
    openDates: l.openDates.filter((d) => d >= today).sort(),
    bookedDates: availability.filter((a) => a.status === "BOOKED").map((a) => a.date),
  };
}
export type OwnerListingView = ReturnType<typeof toOwnerView>;

/** Load the caller's listing as the owner view, or null. */
export async function ownListingView(userId: string, today: string): Promise<OwnerListingView | null> {
  const listing = await ownListing(userId);
  if (!listing) return null;
  const bookings = await prisma.booking.findMany({
    where: { crewProfileId: listing.id },
    select: { state: true, dates: true },
  });
  return toOwnerView(listing, bookings, today);
}

/** A booking holds its days once the crew member has accepted it, until it is cancelled. */
const holdsDays = (state: string) => state !== "REQUESTED" && !state.startsWith("CANCELLED");

/** Public availability, derived on every read and never stored: BOOKED when a live
    booking covers the day, else OPEN when the crew member marked it. A day in
    neither set is simply absent — the board renders absence as closed. */
export function derivedAvailability(
  openDates: string[],
  bookings: BookingDays[],
  today: string,
): { date: string; status: "OPEN" | "BOOKED" }[] {
  const days = new Map<string, "OPEN" | "BOOKED">();
  for (const d of openDates) if (d >= today) days.set(d, "OPEN");
  for (const b of bookings) {
    if (!holdsDays(b.state) || !Array.isArray(b.dates)) continue;
    for (const d of b.dates) if (typeof d === "string" && d >= today) days.set(d, "BOOKED");
  }
  return [...days.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([date, status]) => ({ date, status }));
}

/** The board/profile shape for a listing. Credentials start empty: the credential
    overrides layer fills them from admin-reviewed documents (V-1). Trips completed
    is a plain count of paid-out bookings — not a score, and nothing sorts on it. */
export function toBoardProfile(l: CrewListing, bookings: BookingDays[], today: string) {
  return {
    id: l.id,
    displayName: l.displayName,
    roles: l.roles,
    homePort: l.homePort,
    regions: l.regions,
    yearsExperience: l.yearsExperience,
    fisheries: l.fisheries,
    vesselExperience: l.vesselExperience,
    dayRateUsd: l.dayRateUsd,
    ...(l.halfDayRateUsd != null ? { halfDayRateUsd: l.halfDayRateUsd } : {}),
    ...(l.tournamentRateUsd != null ? { tournamentRateUsd: l.tournamentRateUsd } : {}),
    bio: l.bio,
    credentials: [] as { kind: string; licenseClass?: string; expiresAt?: string; verified?: boolean }[],
    availability: derivedAvailability(l.openDates, bookings, today),
    stats: { tripsCompleted: bookings.filter((b) => b.state === "PAID_OUT").length },
    synthetic: false,
  };
}
