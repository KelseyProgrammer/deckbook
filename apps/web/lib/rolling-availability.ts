import seed from "../data/seed-crew.json";

/* The synthetic board's availability rolls with the calendar (G-1). The seed file
   holds a fixed 14-day pattern from a fixed start date; served as-is it falls
   behind and the board reads as weeks out of date. Every read shifts the whole
   pattern so its first day is today on the South Florida docks — same gaps, same
   open/booked statuses, never stale, no regeneration. Applies only to the seed
   registry; real listings (when they exist) carry real dates and must not pass
   through here. Dates stay coarse calendar days (D-3). */

type Dated = { availability: { date: string; status: string }[] };

const toUtc = (iso: string) => Date.parse(`${iso}T00:00:00Z`);

const FISHERY_DAY = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/New_York",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Today's calendar date ("YYYY-MM-DD") in Eastern time — the fishery's day, not the server's. */
export function todayInFishery(now: Date = new Date()): string {
  return FISHERY_DAY.format(now);
}

function earliest(profiles: Dated[]): string | undefined {
  return profiles.flatMap((p) => p.availability.map((a) => a.date)).sort()[0];
}

/** First day of the seed file's window — the anchor every profile shifts from. */
export const seedWindowStart = earliest((seed as unknown as { profiles: Dated[] }).profiles);

/** Shift every availability date so `anchor` (default: the earliest date in
    `profiles`) lands on `today`. Returns new objects; the input is never mutated
    (the seed array is a shared module-level value). */
export function rollAvailability<T extends Dated>(
  profiles: T[],
  today: string,
  anchor: string | undefined = earliest(profiles),
): T[] {
  if (!anchor) return profiles;
  const shift = toUtc(today) - toUtc(anchor);
  if (shift === 0) return profiles;
  return profiles.map((p) => ({
    ...p,
    availability: p.availability.map((a) => ({
      ...a,
      date: new Date(toUtc(a.date) + shift).toISOString().slice(0, 10),
    })),
  }));
}
