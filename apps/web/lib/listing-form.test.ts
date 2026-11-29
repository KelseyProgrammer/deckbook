import { describe, expect, it } from "vitest";
import { CrewListingInput, LISTING_PORTS } from "@deckbook/types";
import { calendarMonths, listingInputFromForm, rawListingFormValues } from "./listing-form";

const form = (entries: [string, string][]) => {
  const fd = new FormData();
  for (const [k, v] of entries) fd.append(k, v);
  return fd;
};

describe("listingInputFromForm — web form → the shared validation's input", () => {
  it("reads every field, with repeated checkboxes as lists and blank optionals left out", () => {
    const input = listingInputFromForm(
      form([
        ["displayName", "Sam Rivera"],
        ["roles", "MATE"],
        ["roles", "COOK"],
        ["homePort", LISTING_PORTS[0]],
        ["regions", "Broward"],
        ["yearsExperience", "6"],
        ["fisheries", "sailfish"],
        ["dayRateUsd", "410"],
        ["halfDayRateUsd", ""],
        ["tournamentRateUsd", " 700 "],
        ["bio", "Hello."],
      ]),
    );
    expect(input).toEqual({
      displayName: "Sam Rivera",
      roles: ["MATE", "COOK"],
      homePort: LISTING_PORTS[0],
      regions: ["Broward"],
      yearsExperience: 6,
      fisheries: ["sailfish"],
      vesselExperience: [],
      dayRateUsd: 410,
      tournamentRateUsd: 700,
      bio: "Hello.",
    });
    expect(CrewListingInput.safeParse(input).success).toBe(true);
  });

  it("a blank years field means zero; a blank day rate stays missing so validation names it", () => {
    const input = listingInputFromForm(form([["displayName", "Sam Rivera"], ["roles", "MATE"], ["homePort", LISTING_PORTS[0]]]));
    expect(input.yearsExperience).toBe(0);
    expect("dayRateUsd" in input).toBe(false);
    expect(CrewListingInput.safeParse(input).success).toBe(false);
  });

  it("never turns junk into a number that could pass", () => {
    for (const bad of ["abc", "12.5", "1e3", "4 hundred", "-5", "0x10"]) {
      const input = listingInputFromForm(
        form([["displayName", "Sam Rivera"], ["roles", "MATE"], ["homePort", LISTING_PORTS[0]], ["dayRateUsd", bad]]),
      );
      expect(CrewListingInput.safeParse(input).success, bad).toBe(false);
    }
  });

  it("accepts a rate typed with a dollar sign or thousands commas", () => {
    const input = listingInputFromForm(form([["dayRateUsd", "$1,250"]]));
    expect(input.dayRateUsd).toBe(1250);
  });

  it("ignores fields the form must never set", () => {
    const input = listingInputFromForm(form([["published", "on"], ["ownerUserId", "x"], ["verified", "true"]])) as Record<string, unknown>;
    for (const key of ["published", "ownerUserId", "verified"]) expect(key in input, key).toBe(false);
  });
});

describe("calendarMonths — the availability grid", () => {
  it("covers today through the window, grouped by month, with leading blanks to the weekday", () => {
    const months = calendarMonths("2026-12-01", 90);
    expect(months.map((m) => m.label)).toEqual(["December 2026", "January 2027", "February 2027", "March 2027"]);
    const dec = months[0];
    expect(dec.leadingBlanks).toBe(2); // 1 Dec 2026 is a Tuesday; weeks start Sunday
    expect(dec.days[0]).toEqual({ date: "2026-12-01", day: 1 });
    expect(dec.days).toHaveLength(31);
    const all = months.flatMap((m) => m.days.map((d) => d.date));
    expect(all[0]).toBe("2026-12-01");
    expect(all[all.length - 1]).toBe("2027-03-01");
    expect(all).toHaveLength(91);
  });

  it("starts mid-month without earlier days", () => {
    const [first] = calendarMonths("2026-12-20", 5);
    expect(first.days.map((d) => d.day)).toEqual([20, 21, 22, 23, 24, 25]);
    expect(first.leadingBlanks).toBe(0); // 20 Dec 2026 is a Sunday
  });
});

describe("rawListingFormValues — what a rejected save shows again", () => {
  it("returns exactly what was typed and ticked, junk included", () => {
    const raw = rawListingFormValues(
      form([["displayName", "  Sam "], ["roles", "MATE"], ["roles", "COOK"], ["dayRateUsd", "four hundred"], ["bio", "hi"]]),
    );
    expect(raw).toEqual({
      displayName: "  Sam ",
      roles: ["MATE", "COOK"],
      homePort: "",
      regions: [],
      yearsExperience: "",
      fisheries: [],
      vesselExperience: [],
      dayRateUsd: "four hundred",
      halfDayRateUsd: "",
      tournamentRateUsd: "",
      bio: "hi",
    });
  });
});
