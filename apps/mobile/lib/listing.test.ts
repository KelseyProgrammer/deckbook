import { describe, expect, it } from "vitest";
import {
  boardStatus,
  fieldErrors,
  fisheryToday,
  isSampleProfileAccount,
  textFromListing,
  toggleDay,
  togglePick,
  type OwnerListing,
} from "./listing";

const listing = (over: Partial<OwnerListing> = {}): OwnerListing => ({
  id: "p-1",
  displayName: "Sam Rivera",
  roles: ["MATE"],
  homePort: "Miami, FL",
  regions: ["Broward"],
  yearsExperience: 6,
  fisheries: [],
  vesselExperience: [],
  dayRateUsd: 410,
  halfDayRateUsd: null,
  tournamentRateUsd: 700,
  bio: "Hi.",
  published: false,
  takenDown: false,
  onBoard: false,
  openDates: [],
  bookedDates: [],
  ...over,
});

describe("textFromListing — a saved listing as form text", () => {
  it("turns numbers into what the inputs show; a missing optional rate is blank", () => {
    expect(textFromListing(listing())).toEqual({
      displayName: "Sam Rivera",
      roles: ["MATE"],
      homePort: "Miami, FL",
      regions: ["Broward"],
      yearsExperience: "6",
      fisheries: [],
      vesselExperience: [],
      dayRateUsd: "410",
      halfDayRateUsd: "",
      tournamentRateUsd: "700",
      bio: "Hi.",
    });
  });
  it("gives a blank form when there is no listing yet", () => {
    const blank = textFromListing(null);
    expect(blank.displayName).toBe("");
    expect(blank.dayRateUsd).toBe("");
    expect(blank.roles).toEqual([]);
  });
});

describe("togglePick — chip groups with a cap", () => {
  it("adds, removes, and refuses to go past the cap", () => {
    expect(togglePick([], "MATE", 3)).toEqual(["MATE"]);
    expect(togglePick(["MATE", "COOK"], "MATE", 3)).toEqual(["COOK"]);
    expect(togglePick(["A", "B", "C"], "D", 3)).toEqual(["A", "B", "C"]);
    expect(togglePick(["A", "B", "C"], "B", 3)).toEqual(["A", "C"]);
  });
  it("never mutates its input", () => {
    const picked = ["MATE"];
    togglePick(picked, "COOK", 3);
    expect(picked).toEqual(["MATE"]);
  });
});

describe("toggleDay — the calendar", () => {
  it("marks and unmarks a day, kept sorted", () => {
    expect(toggleDay(["2026-12-05"], "2026-12-02", [])).toEqual(["2026-12-02", "2026-12-05"]);
    expect(toggleDay(["2026-12-02", "2026-12-05"], "2026-12-02", [])).toEqual(["2026-12-05"]);
  });
  it("leaves a booked day alone", () => {
    expect(toggleDay(["2026-12-05"], "2026-12-03", ["2026-12-03"])).toEqual(["2026-12-05"]);
  });
});

describe("boardStatus — one plain statement and at most one action", () => {
  it("not on the board yet → offer to put it on", () => {
    expect(boardStatus(listing())).toMatchObject({ heading: "Not on the board yet", action: "PUBLISH" });
  });
  it("on the board → offer to take it off", () => {
    expect(boardStatus(listing({ published: true, onBoard: true }))).toMatchObject({
      heading: "On the board",
      action: "UNPUBLISH",
    });
  });
  it("taken down by an admin → no action, whatever the owner's own switch says", () => {
    const s = boardStatus(listing({ published: true, takenDown: true }));
    expect(s.heading).toBe("Taken off the board by DECKBOOK");
    expect(s.action).toBeNull();
  });
});

describe("fieldErrors — the server's per-field messages off a failed request", () => {
  it("reads the fields map better-fetch spreads onto the error", () => {
    expect(fieldErrors({ status: 400, error: "Check the highlighted fields.", fields: { dayRateUsd: "x" } })).toEqual({
      dayRateUsd: "x",
    });
  });
  it("is empty for anything else", () => {
    expect(fieldErrors(null)).toEqual({});
    expect(fieldErrors({ status: 500 })).toEqual({});
    expect(fieldErrors({ fields: "nope" })).toEqual({});
  });
});

describe("isSampleProfileAccount", () => {
  it("is true only for the server's sample-profile answer", () => {
    expect(isSampleProfileAccount({ status: 404, error: "x", reason: "SAMPLE_PROFILE" })).toBe(true);
  });
  it("is false for a plain 'no listing yet', other errors and nothing", () => {
    expect(isSampleProfileAccount({ status: 404, error: "You don't have a listing yet." })).toBe(false);
    expect(isSampleProfileAccount({ status: 500, reason: "OTHER" })).toBe(false);
    expect(isSampleProfileAccount(null)).toBe(false);
    expect(isSampleProfileAccount("SAMPLE_PROFILE")).toBe(false);
  });
});

describe("fisheryToday", () => {
  it("is the Eastern-time calendar day, matching the server", () => {
    expect(fisheryToday(new Date("2026-12-01T02:30:00Z"))).toBe("2026-11-30");
    expect(fisheryToday(new Date("2026-12-01T05:00:00Z"))).toBe("2026-12-01");
  });
});
