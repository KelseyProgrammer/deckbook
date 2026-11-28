import { describe, expect, it } from "vitest";
import { rollAvailability, todayInFishery } from "./rolling-availability";

const p = (id: string, dates: [string, string][]) => ({
  id,
  availability: dates.map(([date, status]) => ({ date, status })),
});

describe("todayInFishery — the calendar day on the South Florida docks", () => {
  it("uses Eastern time, not UTC", () => {
    // 02:30 UTC on Dec 1 is still Nov 30 in Florida (EST, UTC-5).
    expect(todayInFishery(new Date("2026-12-01T02:30:00Z"))).toBe("2026-11-30");
    expect(todayInFishery(new Date("2026-12-01T05:00:00Z"))).toBe("2026-12-01");
  });
  it("follows daylight time in summer", () => {
    // 03:30 UTC on Jul 2 is 23:30 on Jul 1 (EDT, UTC-4).
    expect(todayInFishery(new Date("2026-07-02T03:30:00Z"))).toBe("2026-07-01");
    expect(todayInFishery(new Date("2026-07-02T04:00:00Z"))).toBe("2026-07-02");
  });
});

describe("rollAvailability", () => {
  const seed = [
    p("a", [["2026-11-28", "OPEN"], ["2026-11-29", "BOOKED"], ["2026-11-30", "UNAVAILABLE"]]),
    p("b", [["2026-11-29", "OPEN"], ["2026-11-30", "OPEN"]]),
  ];

  it("moves the earliest seeded date to today and keeps every gap and status", () => {
    const out = rollAvailability(seed, "2026-12-20");
    expect(out[0].availability).toEqual([
      { date: "2026-12-20", status: "OPEN" },
      { date: "2026-12-21", status: "BOOKED" },
      { date: "2026-12-22", status: "UNAVAILABLE" },
    ]);
    // b's window opened a day after the board's start — it still does.
    expect(out[1].availability.map((a) => a.date)).toEqual(["2026-12-21", "2026-12-22"]);
  });

  it("crosses month and year ends correctly", () => {
    const out = rollAvailability(seed, "2026-12-31");
    expect(out[0].availability.map((a) => a.date)).toEqual(["2026-12-31", "2027-01-01", "2027-01-02"]);
  });

  it("handles a leap day", () => {
    const out = rollAvailability(seed, "2028-02-28");
    expect(out[0].availability.map((a) => a.date)).toEqual(["2028-02-28", "2028-02-29", "2028-03-01"]);
  });

  it("is a no-op when the seed already starts today", () => {
    expect(rollAvailability(seed, "2026-11-28")).toEqual(seed);
  });

  it("also rolls backwards if the seed starts in the future", () => {
    const out = rollAvailability(seed, "2026-11-01");
    expect(out[0].availability[0].date).toBe("2026-11-01");
  });

  it("never mutates its input and keeps other fields", () => {
    const input = [{ ...p("a", [["2026-11-28", "OPEN"]]), displayName: "X" }];
    const snapshot = JSON.stringify(input);
    const out = rollAvailability(input, "2027-01-15");
    expect(JSON.stringify(input)).toBe(snapshot);
    expect(out[0].displayName).toBe("X");
    expect(out[0]).not.toBe(input[0]);
  });

  it("anchors to a given start so one profile rolls the same way as the whole board", () => {
    const [b] = rollAvailability([seed[1]], "2026-12-20", "2026-11-28");
    expect(b.availability.map((a) => a.date)).toEqual(["2026-12-21", "2026-12-22"]);
  });

  it("passes profiles through when nothing is seeded", () => {
    const empty = [p("a", [])];
    expect(rollAvailability(empty, "2026-12-20")).toEqual(empty);
  });
});
