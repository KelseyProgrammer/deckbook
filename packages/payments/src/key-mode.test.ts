import { describe, expect, it } from "vitest";
import { stripeKeyMode, stripeKeyModeProblem } from "./key-mode.mjs";

const SK_TEST = "sk_test_abc";
const SK_LIVE = "sk_live_abc";
const PK_TEST = "pk_test_abc";
const PK_LIVE = "pk_live_abc";

describe("stripeKeyMode", () => {
  it("reads the mode from secret, restricted and publishable keys", () => {
    expect(stripeKeyMode(SK_TEST)).toBe("test");
    expect(stripeKeyMode(SK_LIVE)).toBe("live");
    expect(stripeKeyMode("rk_test_abc")).toBe("test");
    expect(stripeKeyMode("rk_live_abc")).toBe("live");
    expect(stripeKeyMode(PK_TEST)).toBe("test");
    expect(stripeKeyMode(PK_LIVE)).toBe("live");
  });
  it("returns null for anything else", () => {
    expect(stripeKeyMode("")).toBeNull();
    expect(stripeKeyMode(undefined)).toBeNull();
    expect(stripeKeyMode("whsec_abc")).toBeNull();
    expect(stripeKeyMode("sk_abc")).toBeNull();
  });
});

describe("stripeKeyModeProblem", () => {
  it("passes with no Stripe keys at all (CI, previews without payments)", () => {
    expect(stripeKeyModeProblem({})).toBeNull();
  });
  it("passes with a matching test pair", () => {
    expect(
      stripeKeyModeProblem({ STRIPE_SECRET_KEY: SK_TEST, NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: PK_TEST }),
    ).toBeNull();
  });
  it("passes with a test secret key alone", () => {
    expect(stripeKeyModeProblem({ STRIPE_SECRET_KEY: SK_TEST })).toBeNull();
  });
  it("refuses a live secret key with a test publishable key", () => {
    expect(
      stripeKeyModeProblem({
        STRIPE_SECRET_KEY: SK_LIVE,
        NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: PK_TEST,
        STRIPE_LIVE_MODE: "confirmed",
      }),
    ).toMatch(/different modes/);
  });
  it("refuses a test secret key with a live publishable key", () => {
    expect(
      stripeKeyModeProblem({ STRIPE_SECRET_KEY: SK_TEST, NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: PK_LIVE }),
    ).toMatch(/different modes/);
  });
  it("refuses a key whose mode can't be read", () => {
    expect(stripeKeyModeProblem({ STRIPE_SECRET_KEY: "not-a-key" })).toMatch(/STRIPE_SECRET_KEY/);
    expect(
      stripeKeyModeProblem({ STRIPE_SECRET_KEY: SK_TEST, NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: "nope" }),
    ).toMatch(/NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY/);
  });
  it("refuses live keys until live mode is explicitly confirmed", () => {
    const env = { STRIPE_SECRET_KEY: SK_LIVE, NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: PK_LIVE };
    expect(stripeKeyModeProblem(env)).toMatch(/STRIPE_LIVE_MODE/);
    expect(stripeKeyModeProblem({ ...env, STRIPE_LIVE_MODE: "true" })).toMatch(/STRIPE_LIVE_MODE/);
    expect(stripeKeyModeProblem({ ...env, STRIPE_LIVE_MODE: "confirmed" })).toBeNull();
  });
  it("refuses a live publishable key alone without confirmation", () => {
    expect(stripeKeyModeProblem({ NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: PK_LIVE })).toMatch(/STRIPE_LIVE_MODE/);
  });
  it("refuses live keys on a Vercel deployment that isn't production, even when confirmed", () => {
    const env = {
      STRIPE_SECRET_KEY: SK_LIVE,
      NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: PK_LIVE,
      STRIPE_LIVE_MODE: "confirmed",
    };
    expect(stripeKeyModeProblem({ ...env, VERCEL_ENV: "preview" })).toMatch(/production/);
    expect(stripeKeyModeProblem({ ...env, VERCEL_ENV: "development" })).toMatch(/production/);
    expect(stripeKeyModeProblem({ ...env, VERCEL_ENV: "production" })).toBeNull();
  });
  it("never puts a key value in the message", () => {
    const msg = stripeKeyModeProblem({
      STRIPE_SECRET_KEY: "sk_live_SECRETVALUE",
      NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: "pk_test_PUBLICVALUE",
      STRIPE_LIVE_MODE: "confirmed",
    });
    expect(msg).not.toMatch(/SECRETVALUE|PUBLICVALUE/);
  });
  it("ignores a confirmation flag when the keys are test keys", () => {
    expect(
      stripeKeyModeProblem({
        STRIPE_SECRET_KEY: SK_TEST,
        NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: PK_TEST,
        STRIPE_LIVE_MODE: "confirmed",
      }),
    ).toBeNull();
  });
});
