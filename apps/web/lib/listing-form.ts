/* Web-form helpers for the listing page (SOW v2 Addendum 1). Pure — no server or
   React imports — so the parsing and the calendar layout are unit-tested. All rules
   stay in the shared validation (packages/types/src/crew-listing.ts); this only
   turns form fields into that validation's input. */

const text = (fd: FormData, key: string) => String(fd.get(key) ?? "").trim();
const list = (fd: FormData, key: string) => fd.getAll(key).map(String);

/** Whole dollars as typed: "410", "$1,250". Anything else is NaN, so the shared
    validation rejects it with the field's message — junk never becomes a price (M-2). */
function dollars(raw: string): number | undefined {
  if (raw === "") return undefined;
  const cleaned = raw.replace(/^\$/, "").replace(/,/g, "").trim();
  return /^\d+$/.test(cleaned) ? Number(cleaned) : Number.NaN;
}

export function listingInputFromForm(fd: FormData) {
  const years = text(fd, "yearsExperience");
  const day = dollars(text(fd, "dayRateUsd"));
  const half = dollars(text(fd, "halfDayRateUsd"));
  const tournament = dollars(text(fd, "tournamentRateUsd"));
  return {
    displayName: text(fd, "displayName"),
    roles: list(fd, "roles"),
    homePort: text(fd, "homePort"),
    regions: list(fd, "regions"),
    yearsExperience: years === "" ? 0 : /^\d+$/.test(years) ? Number(years) : Number.NaN,
    fisheries: list(fd, "fisheries"),
    vesselExperience: list(fd, "vesselExperience"),
    ...(day !== undefined ? { dayRateUsd: day } : {}),
    ...(half !== undefined ? { halfDayRateUsd: half } : {}),
    ...(tournament !== undefined ? { tournamentRateUsd: tournament } : {}),
    bio: text(fd, "bio"),
  };
}

/** What the form's inputs hold — strings for the typed numbers, so a rejected save
    can show the form again exactly as the person left it. */
export type ListingFormValues = {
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

/** The submitted form, untouched — fed back as the form's defaults after a save. */
export function rawListingFormValues(fd: FormData): ListingFormValues {
  return {
    displayName: String(fd.get("displayName") ?? ""),
    roles: list(fd, "roles"),
    homePort: String(fd.get("homePort") ?? ""),
    regions: list(fd, "regions"),
    yearsExperience: String(fd.get("yearsExperience") ?? ""),
    fisheries: list(fd, "fisheries"),
    vesselExperience: list(fd, "vesselExperience"),
    dayRateUsd: String(fd.get("dayRateUsd") ?? ""),
    halfDayRateUsd: String(fd.get("halfDayRateUsd") ?? ""),
    tournamentRateUsd: String(fd.get("tournamentRateUsd") ?? ""),
    bio: String(fd.get("bio") ?? ""),
  };
}

export type CalendarMonth = {
  label: string; // "December 2026"
  leadingBlanks: number; // empty cells before the first shown day (weeks start Sunday)
  days: { date: string; day: number }[];
};

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/** Today through `windowDays` ahead, grouped by month for a 7-column grid. */
export function calendarMonths(today: string, windowDays: number): CalendarMonth[] {
  const start = Date.parse(`${today}T00:00:00Z`);
  const months: CalendarMonth[] = [];
  for (let i = 0; i <= windowDays; i++) {
    const d = new Date(start + i * 86_400_000);
    const label = `${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
    let month = months[months.length - 1];
    if (!month || month.label !== label) {
      month = { label, leadingBlanks: d.getUTCDay(), days: [] };
      months.push(month);
    }
    month.days.push({ date: d.toISOString().slice(0, 10), day: d.getUTCDate() });
  }
  return months;
}
