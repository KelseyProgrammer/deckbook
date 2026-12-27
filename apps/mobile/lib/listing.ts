// Pure helpers for the listing screen (no RN or auth imports — unit-tested).
// The wire shape mirrors toOwnerView() in apps/web/lib/crew-listings.ts — keep them
// in step. Validation and form parsing are NOT mirrored: they come from
// @deckbook/types, the same code the web form and the server run.
// Copy: marketplace vocabulary only (M-1); the crew member's own switches and
// calendar, never anything assigned (M-2/M-3).
import { BLANK_LISTING_TEXT, type ListingTextValues } from "@deckbook/types";

export type OwnerListing = {
  id: string;
  displayName: string;
  roles: string[];
  homePort: string;
  regions: string[];
  yearsExperience: number;
  fisheries: string[];
  vesselExperience: string[];
  dayRateUsd: number;
  halfDayRateUsd: number | null;
  tournamentRateUsd: number | null;
  bio: string;
  published: boolean;
  takenDown: boolean;
  onBoard: boolean;
  openDates: string[];
  bookedDates: string[];
};

const money = (n: number | null) => (n == null ? "" : String(n));

/** A saved listing as the text the form's inputs hold; blank when there is none. */
export function textFromListing(l: OwnerListing | null): ListingTextValues {
  if (!l) return { ...BLANK_LISTING_TEXT };
  return {
    displayName: l.displayName,
    roles: l.roles,
    homePort: l.homePort,
    regions: l.regions,
    yearsExperience: String(l.yearsExperience),
    fisheries: l.fisheries,
    vesselExperience: l.vesselExperience,
    dayRateUsd: money(l.dayRateUsd),
    halfDayRateUsd: money(l.halfDayRateUsd),
    tournamentRateUsd: money(l.tournamentRateUsd),
    bio: l.bio,
  };
}

/** Toggle one option in a chip group, never past `max` picks. */
export function togglePick(picked: string[], value: string, max: number): string[] {
  if (picked.includes(value)) return picked.filter((v) => v !== value);
  return picked.length >= max ? picked : [...picked, value];
}

/** Toggle one open day. A booked day is not the calendar's to change. */
export function toggleDay(open: string[], date: string, booked: string[]): string[] {
  if (booked.includes(date)) return open;
  return open.includes(date) ? open.filter((d) => d !== date) : [...open, date].sort();
}

export type BoardStatus = {
  heading: string;
  body: string;
  action: "PUBLISH" | "UNPUBLISH" | null;
};

/** Where the listing stands, in one statement, with at most one action. */
export function boardStatus(l: OwnerListing): BoardStatus {
  if (l.takenDown) {
    return {
      heading: "Taken off the board by DECKBOOK",
      body: "An administrator has taken this listing off the board. Your details and your bookings are unchanged.",
      action: null,
    };
  }
  if (l.published) {
    return {
      heading: "On the board",
      body: "Boats can find your listing and send you requests. You accept or decline each one.",
      action: "UNPUBLISH",
    };
  }
  return {
    heading: "Not on the board yet",
    body: "Only you can see this listing. Put it on the board when you're ready; you can take it off again at any time.",
    action: "PUBLISH",
  };
}

/** The server's per-field messages from a failed save (better-fetch spreads the JSON
    body onto the error object). Empty when there are none. */
export function fieldErrors(error: unknown): Record<string, string> {
  const fields = (error as { fields?: unknown } | null)?.fields;
  if (!fields || typeof fields !== "object") return {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(fields as Record<string, unknown>)) {
    if (typeof v === "string") out[k] = v;
  }
  return out;
}

/** True when the server says this account drives a sample profile (the demo accounts):
    it has no listing and can never create one. The answer is a 404 carrying
    `reason: "SAMPLE_PROFILE"` (apps/web/lib/listing-http.ts). */
export function isSampleProfileAccount(error: unknown): boolean {
  return (
    !!error && typeof error === "object" && (error as { reason?: unknown }).reason === "SAMPLE_PROFILE"
  );
}

/** Today's calendar date on the South Florida docks ("YYYY-MM-DD"), the same day
    the server uses. Falls back to the device's own date if the runtime has no
    time-zone data — the server drops any day outside its window either way. */
export function fisheryToday(now: Date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/New_York",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(now);
    if (/^\d{4}-\d{2}-\d{2}$/.test(parts)) return parts;
  } catch {
    // fall through to the device date
  }
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
