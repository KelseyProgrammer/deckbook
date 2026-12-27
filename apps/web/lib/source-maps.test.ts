import { describe, expect, it } from "vitest";
// @ts-expect-error — plain .mjs build script shared with next.config.mjs, no types
import { sourceMapsWanted, sourceMapUploadWanted } from "../../../scripts/source-maps.mjs";

const FULL = { VERCEL_ENV: "production", SENTRY_AUTH_TOKEN: "t", SENTRY_ORG: "o", SENTRY_PROJECT: "p" };

describe("source maps for error reports — when a build makes and uploads them", () => {
  it("uploads on the production deployment with all three credentials", () => {
    expect(sourceMapUploadWanted(FULL)).toBe(true);
    expect(sourceMapsWanted(FULL)).toBe(true);
  });

  it("never on previews, CI or local builds, even with credentials", () => {
    for (const VERCEL_ENV of ["preview", "development", undefined]) {
      expect(sourceMapUploadWanted({ ...FULL, VERCEL_ENV })).toBe(false);
      expect(sourceMapsWanted({ ...FULL, VERCEL_ENV })).toBe(false);
    }
  });

  it("not when any credential is missing or blank — the build is then exactly as before", () => {
    for (const name of ["SENTRY_AUTH_TOKEN", "SENTRY_ORG", "SENTRY_PROJECT"]) {
      expect(sourceMapsWanted({ ...FULL, [name]: undefined })).toBe(false);
      expect(sourceMapsWanted({ ...FULL, [name]: "  " })).toBe(false);
    }
  });

  it("DECKBOOK_SOURCE_MAPS=emit writes maps for a hand check but never uploads", () => {
    expect(sourceMapsWanted({ DECKBOOK_SOURCE_MAPS: "emit" })).toBe(true);
    expect(sourceMapUploadWanted({ DECKBOOK_SOURCE_MAPS: "emit" })).toBe(false);
    expect(sourceMapsWanted({ DECKBOOK_SOURCE_MAPS: "1" })).toBe(false);
  });
});
