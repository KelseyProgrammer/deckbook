import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const constructEvent = vi.fn();
vi.mock("./stripe", () => ({ stripeClient: () => ({ webhooks: { constructEvent } }) }));

import { verifyStripeEvent } from "./webhook";

describe("verifyStripeEvent mode check", () => {
  beforeEach(() => {
    constructEvent.mockReset();
    vi.stubEnv("STRIPE_CONNECT_WEBHOOK_SECRET", "whsec_x");
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("returns a test-mode event under a test key", () => {
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_abc");
    constructEvent.mockReturnValue({ id: "evt_1", livemode: false });
    expect(verifyStripeEvent("{}", "sig").id).toBe("evt_1");
  });

  it("returns a live event under a live key", () => {
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_live_abc");
    constructEvent.mockReturnValue({ id: "evt_2", livemode: true });
    expect(verifyStripeEvent("{}", "sig").id).toBe("evt_2");
  });

  it("rejects a test-mode event under a live key", () => {
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_live_abc");
    constructEvent.mockReturnValue({ id: "evt_3", livemode: false });
    expect(() => verifyStripeEvent("{}", "sig")).toThrow(/mode/);
  });

  it("rejects a live event under a test key", () => {
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_abc");
    constructEvent.mockReturnValue({ id: "evt_4", livemode: true });
    expect(() => verifyStripeEvent("{}", "sig")).toThrow(/mode/);
  });

  it("still propagates a bad signature", () => {
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_abc");
    constructEvent.mockImplementation(() => {
      throw new Error("bad signature");
    });
    expect(() => verifyStripeEvent("{}", "sig")).toThrow(/bad signature/);
  });
});
