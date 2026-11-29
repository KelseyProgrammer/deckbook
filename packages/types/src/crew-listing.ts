import { z } from "zod";

/* Crew-created listings (SOW v2 Addendum 1). ONE validation shared by the web
   form, the JSON API and the mobile app. Rules it encodes:
   - M-2: rates are whatever the crew member types. The bounds below are technical
     (a positive whole-dollar amount the database can hold), never pricing policy —
     no floor, no ceiling, no default, no suggestion.
   - D-3: location is a port and regions picked from fixed lists; nothing typed.
   - D-1: no health or medical fields exist here, and none may be added.
   - V-1: nothing a client sends can set a verified flag — unknown keys are dropped. */

export const LISTING_ROLES = [
  "MATE", "DECKHAND", "CAPTAIN", "SECOND_CAPTAIN", "ENGINEER", "COOK", "STEWARDESS", "SONAR_OPERATOR",
] as const;

export const LISTING_PORTS = [
  "Islamorada, FL", "Key West, FL", "Marathon, FL", "Key Largo, FL", "Miami, FL", "Fort Lauderdale, FL",
  "Pompano Beach, FL", "Lighthouse Point, FL", "Palm Beach, FL", "Jupiter, FL", "Stuart, FL", "Boca Raton, FL",
] as const;

export const LISTING_REGIONS = [
  "Upper Keys", "Lower Keys", "Miami–Dade", "Broward", "Palm Beach", "Treasure Coast", "Bahamas runs",
] as const;

export const LISTING_FISHERIES = [
  "sailfish", "kite fishing", "offshore troll", "daytime swordfish", "mahi run", "bottom / deep drop",
  "tournament", "wreck & reef", "live bait",
] as const;

export const LISTING_VESSELS = [
  "sportfisher 40–60ft", "sportfisher 60ft+", "center console", "express", "outriggers/kites rigging",
  "seakeeper-equipped", "cat hulls",
] as const;

export const LISTING_BIO_MAX = 600;
export const LISTING_NAME_MAX = 60;
/** How far ahead a crew member can mark days open. */
export const LISTING_AVAILABILITY_DAYS = 90;
/** Technical bound only (fits a 32-bit column with room to spare) — not a price cap (M-2). */
const RATE_TECHNICAL_MAX = 1_000_000;

const rate = z.number().int().positive().max(RATE_TECHNICAL_MAX);
const unique = <T>(items: T[]) => new Set(items).size === items.length;
const picks = <T extends readonly [string, ...string[]]>(options: T, max: number) =>
  z.array(z.enum(options)).max(max).refine(unique).default([]);

export const CrewListingInput = z.object({
  displayName: z.string().trim().min(2).max(LISTING_NAME_MAX),
  roles: z.array(z.enum(LISTING_ROLES)).min(1).max(3).refine(unique),
  homePort: z.enum(LISTING_PORTS),
  regions: picks(LISTING_REGIONS, 4),
  yearsExperience: z.number().int().min(0).max(60).default(0),
  fisheries: picks(LISTING_FISHERIES, 6),
  vesselExperience: picks(LISTING_VESSELS, 5),
  dayRateUsd: rate,
  halfDayRateUsd: rate.optional(),
  tournamentRateUsd: rate.optional(),
  bio: z.string().trim().max(LISTING_BIO_MAX).default(""),
});
export type CrewListingInput = z.infer<typeof CrewListingInput>;

const FIELD_MESSAGES: Record<string, string> = {
  displayName: `Enter the name to show on your listing (2 to ${LISTING_NAME_MAX} characters).`,
  roles: "Pick at least one role, up to three.",
  homePort: "Pick your home port from the list.",
  regions: "Pick up to four regions from the list.",
  yearsExperience: "Enter your seasons of experience as a whole number.",
  fisheries: "Pick up to six fisheries from the list.",
  vesselExperience: "Pick up to five vessel types from the list.",
  dayRateUsd: "Enter your day rate in whole dollars.",
  halfDayRateUsd: "Enter your half-day rate in whole dollars, or leave it blank.",
  tournamentRateUsd: "Enter your tournament rate in whole dollars, or leave it blank.",
  bio: `Keep the bio to ${LISTING_BIO_MAX} characters.`,
};

/** Field → one plain sentence, or null when the input is valid. Same copy on web and mobile. */
export function listingInputErrors(input: unknown): Record<string, string> | null {
  const result = CrewListingInput.safeParse(input);
  if (result.success) return null;
  const errors: Record<string, string> = {};
  for (const issue of result.error.issues) {
    const field = String(issue.path[0] ?? "form");
    errors[field] ??= FIELD_MESSAGES[field] ?? "Check this field.";
  }
  return errors;
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86_400_000;

/** The open days worth storing: real calendar days from `today` through the
    availability window, unique and sorted. Everything else is dropped silently —
    a stale client must never be able to fail a save over an expired day. */
export function normalizeOpenDates(input: unknown, today: string): string[] {
  if (!Array.isArray(input)) return [];
  const start = Date.parse(`${today}T00:00:00Z`);
  const end = start + LISTING_AVAILABILITY_DAYS * DAY_MS;
  const kept = new Set<string>();
  for (const value of input) {
    if (typeof value !== "string" || !ISO_DAY.test(value)) continue;
    const t = Date.parse(`${value}T00:00:00Z`);
    if (Number.isNaN(t) || new Date(t).toISOString().slice(0, 10) !== value) continue;
    if (t < start || t > end) continue;
    kept.add(value);
  }
  return [...kept].sort();
}

// ---------- Form plumbing shared by the web form and the mobile screen ----------

/** What a listing form's inputs hold — strings for the typed numbers. */
export type ListingTextValues = {
  displayName: string;
  roles: string[];
  homePort: string;
  regions: string[];
  yearsExperience: string;
  fisheries: string[];
  vesselExperience: string[];
  dayRateUsd: string;
  halfDayRateUsd: string;
  tournamentRateUsd: string;
  bio: string;
};

export const BLANK_LISTING_TEXT: ListingTextValues = {
  displayName: "",
  roles: [],
  homePort: "",
  regions: [],
  yearsExperience: "",
  fisheries: [],
  vesselExperience: [],
  dayRateUsd: "",
  halfDayRateUsd: "",
  tournamentRateUsd: "",
  bio: "",
};

/** Whole dollars as typed: "410", "$1,250". Blank is "not given"; anything else is
    NaN, so CrewListingInput rejects it with the field's message — junk never becomes
    a price (M-2). */
function typedDollars(raw: string): number | undefined {
  const text = raw.trim();
  if (text === "") return undefined;
  const cleaned = text.replace(/^\$/, "").replace(/,/g, "").trim();
  return /^\d+$/.test(cleaned) ? Number(cleaned) : Number.NaN;
}

/** Typed form values → the input CrewListingInput validates. No rules here. */
export function listingInputFromText(v: ListingTextValues) {
  const years = v.yearsExperience.trim();
  const day = typedDollars(v.dayRateUsd);
  const half = typedDollars(v.halfDayRateUsd);
  const tournament = typedDollars(v.tournamentRateUsd);
  return {
    displayName: v.displayName.trim(),
    roles: v.roles,
    homePort: v.homePort.trim(),
    regions: v.regions,
    yearsExperience: years === "" ? 0 : /^\d+$/.test(years) ? Number(years) : Number.NaN,
    fisheries: v.fisheries,
    vesselExperience: v.vesselExperience,
    ...(day !== undefined ? { dayRateUsd: day } : {}),
    ...(half !== undefined ? { halfDayRateUsd: half } : {}),
    ...(tournament !== undefined ? { tournamentRateUsd: tournament } : {}),
    bio: v.bio.trim(),
  };
}

export type CalendarMonth = {
  label: string; // "December 2026"
  leadingBlanks: number; // empty cells before the first shown day (weeks start Sunday)
  days: { date: string; day: number }[];
};

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/** Today through `windowDays` ahead, grouped by month for a 7-column grid. */
export function calendarMonths(today: string, windowDays: number): CalendarMonth[] {
  const start = Date.parse(`${today}T00:00:00Z`);
  const months: CalendarMonth[] = [];
  for (let i = 0; i <= windowDays; i++) {
    const d = new Date(start + i * DAY_MS);
    const label = `${MONTH_NAMES[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
    let month = months[months.length - 1];
    if (!month || month.label !== label) {
      month = { label, leadingBlanks: d.getUTCDay(), days: [] };
      months.push(month);
    }
    month.days.push({ date: d.toISOString().slice(0, 10), day: d.getUTCDate() });
  }
  return months;
}
