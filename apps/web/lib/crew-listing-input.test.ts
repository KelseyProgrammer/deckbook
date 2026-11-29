import { describe, expect, it } from "vitest";
import {
  CrewListingInput,
  LISTING_PORTS,
  LISTING_REGIONS,
  listingInputErrors,
  normalizeOpenDates,
} from "@deckbook/types";

const valid = {
  displayName: "Sam Rivera",
  roles: ["MATE"],
  homePort: LISTING_PORTS[0],
  dayRateUsd: 350,
};

describe("CrewListingInput — one validation for web, API and mobile", () => {
  it("accepts the four required fields and fills the optional ones", () => {
    const r = CrewListingInput.parse(valid);
    expect(r).toMatchObject({
      displayName: "Sam Rivera",
      roles: ["MATE"],
      regions: [],
      fisheries: [],
      vesselExperience: [],
      yearsExperience: 0,
      bio: "",
    });
    expect(r.halfDayRateUsd).toBeUndefined();
  });

  it("trims the name and bio", () => {
    const r = CrewListingInput.parse({ ...valid, displayName: "  Sam Rivera ", bio: "  hi  " });
    expect(r.displayName).toBe("Sam Rivera");
    expect(r.bio).toBe("hi");
  });

  it("requires a name, a role, a port and a day rate", () => {
    for (const key of ["displayName", "roles", "homePort", "dayRateUsd"] as const) {
      const input: Record<string, unknown> = { ...valid };
      delete input[key];
      expect(CrewListingInput.safeParse(input).success, key).toBe(false);
    }
    expect(CrewListingInput.safeParse({ ...valid, roles: [] }).success).toBe(false);
  });

  it("only takes ports and regions from the fixed lists (D-3: no typed locations)", () => {
    expect(CrewListingInput.safeParse({ ...valid, homePort: "12 Dock St, Miami" }).success).toBe(false);
    expect(CrewListingInput.safeParse({ ...valid, regions: ["My backyard"] }).success).toBe(false);
    expect(CrewListingInput.safeParse({ ...valid, regions: [LISTING_REGIONS[0]] }).success).toBe(true);
  });

  it("rejects unknown roles and duplicate picks", () => {
    expect(CrewListingInput.safeParse({ ...valid, roles: ["PIRATE"] }).success).toBe(false);
    expect(CrewListingInput.safeParse({ ...valid, roles: ["MATE", "MATE"] }).success).toBe(false);
  });

  it("takes any positive whole-dollar rate — no floor, ceiling or suggestion (M-2)", () => {
    for (const rate of [1, 40, 350, 5000, 25000]) {
      expect(CrewListingInput.safeParse({ ...valid, dayRateUsd: rate }).success, String(rate)).toBe(true);
    }
    for (const rate of [0, -5, 12.5, Number.NaN, 2_000_000]) {
      expect(CrewListingInput.safeParse({ ...valid, dayRateUsd: rate }).success, String(rate)).toBe(false);
    }
  });

  it("optional rates follow the same rule and may be left out", () => {
    expect(CrewListingInput.parse({ ...valid, halfDayRateUsd: 200, tournamentRateUsd: 900 })).toMatchObject({
      halfDayRateUsd: 200,
      tournamentRateUsd: 900,
    });
    expect(CrewListingInput.safeParse({ ...valid, halfDayRateUsd: 0 }).success).toBe(false);
  });

  it("caps the bio and the years", () => {
    expect(CrewListingInput.safeParse({ ...valid, bio: "x".repeat(601) }).success).toBe(false);
    expect(CrewListingInput.safeParse({ ...valid, yearsExperience: 61 }).success).toBe(false);
    expect(CrewListingInput.safeParse({ ...valid, yearsExperience: 2.5 }).success).toBe(false);
  });

  it("ignores fields a client must never set", () => {
    const r = CrewListingInput.parse({
      ...valid,
      verified: true,
      published: true,
      ownerUserId: "someone-else",
      credentials: [{ kind: "TWIC", verified: true }],
      stats: { tripsCompleted: 999 },
    }) as Record<string, unknown>;
    for (const key of ["verified", "published", "ownerUserId", "credentials", "stats"]) {
      expect(key in r, key).toBe(false);
    }
  });
});

describe("listingInputErrors — one plain sentence per field", () => {
  it("returns null for valid input", () => {
    expect(listingInputErrors(valid)).toBeNull();
  });
  it("names each failing field once", () => {
    const errs = listingInputErrors({ displayName: "", roles: [], homePort: "x", dayRateUsd: 0 });
    expect(Object.keys(errs ?? {}).sort()).toEqual(["dayRateUsd", "displayName", "homePort", "roles"]);
    expect(errs?.dayRateUsd).toMatch(/whole dollars/i);
  });
});

describe("normalizeOpenDates", () => {
  const today = "2026-12-01";
  it("keeps real days from today to 90 days out, sorted and unique", () => {
    expect(
      normalizeOpenDates(["2026-12-05", "2026-12-01", "2026-12-05", "2027-03-01"], today),
    ).toEqual(["2026-12-01", "2026-12-05", "2027-03-01"]);
  });
  it("drops past days, days past the window, and anything that isn't a real date", () => {
    expect(
      normalizeOpenDates(["2026-11-30", "2027-03-02", "2026-02-31", "tomorrow", "", "2026-12-1"], today),
    ).toEqual([]);
  });
  it("tolerates non-arrays and non-strings", () => {
    expect(normalizeOpenDates(undefined, today)).toEqual([]);
    expect(normalizeOpenDates([1, null, "2026-12-02"], today)).toEqual(["2026-12-02"]);
  });
});
