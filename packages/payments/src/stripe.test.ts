import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

describe("stripeClient key-mode guard", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.unstubAllEnvs();
    vi.stubEnv("VERCEL_ENV", "");
    vi.stubEnv("STRIPE_LIVE_MODE", "");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("builds a client for a matching test pair", async () => {
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_abc");
    vi.stubEnv("NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY", "pk_test_abc");
    const { stripeClient } = await import("./stripe");
    expect(stripeClient()).toBeTruthy();
  });

  it("throws on mixed modes, on every call, without leaking a key", async () => {
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_SECRETVALUE");
    vi.stubEnv("NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY", "pk_live_abc");
    const { stripeClient } = await import("./stripe");
    expect(() => stripeClient()).toThrow(/different modes/);
    expect(() => stripeClient()).toThrow(/different modes/);
    try {
      stripeClient();
    } catch (e) {
      expect(String(e)).not.toMatch(/SECRETVALUE/);
    }
  });

  it("throws on live keys without confirmation", async () => {
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_live_abc");
    vi.stubEnv("NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY", "pk_live_abc");
    const { stripeClient } = await import("./stripe");
    expect(() => stripeClient()).toThrow(/STRIPE_LIVE_MODE/);
  });

  it("still reports a missing secret key", async () => {
    vi.stubEnv("STRIPE_SECRET_KEY", "");
    vi.stubEnv("NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY", "");
    const { stripeClient } = await import("./stripe");
    expect(() => stripeClient()).toThrow(/STRIPE_SECRET_KEY is not set/);
  });
});
