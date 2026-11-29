import { beforeEach, describe, expect, it, vi } from "vitest";

const stripe = vi.hoisted(() => ({ list: vi.fn(), create: vi.fn() }));
vi.mock("./stripe", () => ({ stripeClient: () => ({ refunds: { list: stripe.list, create: stripe.create } }) }));

import { isRefundRace, planCancelRefund, refundBookingToTarget } from "./cancel-refund";

const r = (id: string, amount: number, status = "succeeded") => ({ id, amount, status });

describe("planCancelRefund — how much more to refund, given what Stripe already shows", () => {
  it("nothing refunded yet: refund the whole target", () => {
    expect(planCancelRefund(11200, [])).toEqual({ createCents: 11200, alreadyCents: 0, adoptId: null, overRefunded: false });
  });
  it("a partial target refunds only that much", () => {
    expect(planCancelRefund(5600, [])).toMatchObject({ createCents: 5600, alreadyCents: 0 });
  });
  it("the target is already refunded: create nothing and adopt the existing refund", () => {
    expect(planCancelRefund(5600, [r("re_1", 5600)])).toEqual({ createCents: 0, alreadyCents: 5600, adoptId: "re_1", overRefunded: false });
  });
  it("less than the target already refunded: top up the difference only", () => {
    expect(planCancelRefund(11200, [r("re_1", 5600)])).toEqual({ createCents: 5600, alreadyCents: 5600, adoptId: "re_1", overRefunded: false });
  });
  it("more than the target already refunded: never refund again, and say so", () => {
    expect(planCancelRefund(5600, [r("re_1", 11200)])).toEqual({ createCents: 0, alreadyCents: 11200, adoptId: "re_1", overRefunded: true });
  });
  it("adds up several refunds and adopts the newest (Stripe lists newest first)", () => {
    expect(planCancelRefund(9000, [r("re_new", 3000), r("re_old", 4000)])).toEqual({
      createCents: 2000, alreadyCents: 7000, adoptId: "re_new", overRefunded: false,
    });
  });
  it("ignores refunds that failed or were cancelled; counts pending ones", () => {
    expect(planCancelRefund(5600, [r("re_f", 5600, "failed"), r("re_c", 5600, "canceled")])).toMatchObject({ createCents: 5600, adoptId: null });
    expect(planCancelRefund(5600, [r("re_p", 5600, "pending")])).toMatchObject({ createCents: 0, adoptId: "re_p" });
  });
  it("a zero target with nothing refunded does nothing", () => {
    expect(planCancelRefund(0, [])).toEqual({ createCents: 0, alreadyCents: 0, adoptId: null, overRefunded: false });
  });
});

describe("refundBookingToTarget — Stripe is the record of what has been refunded", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    stripe.list.mockResolvedValue({ data: [] });
    stripe.create.mockResolvedValue({ id: "re_new" });
  });

  it("first attempt: reads the payment's refunds, then refunds the target once", async () => {
    const out = await refundBookingToTarget("pi_1", 5600, "b1");
    expect(stripe.list).toHaveBeenCalledWith({ payment_intent: "pi_1", limit: 100 });
    expect(stripe.create).toHaveBeenCalledWith(
      { payment_intent: "pi_1", amount: 5600, metadata: { bookingId: "b1", purpose: "cancellation" } },
      { idempotencyKey: "cancel-refund-b1-0" },
    );
    expect(out).toEqual({ refundId: "re_new", refundedNowCents: 5600, alreadyCents: 0, overRefunded: false });
  });

  it("a retry after the refund landed but our write was lost: adopts it, refunds nothing more", async () => {
    stripe.list.mockResolvedValue({ data: [r("re_1", 5600)] });
    const out = await refundBookingToTarget("pi_1", 5600, "b1");
    expect(stripe.create).not.toHaveBeenCalled();
    expect(out).toEqual({ refundId: "re_1", refundedNowCents: 0, alreadyCents: 5600, overRefunded: false });
  });

  it("a retry that now calls for more (a different cancel outcome): tops up under a NEW key, so it is not stuck behind the first", async () => {
    stripe.list.mockResolvedValue({ data: [r("re_1", 5600)] });
    stripe.create.mockResolvedValue({ id: "re_2" });
    const out = await refundBookingToTarget("pi_1", 11200, "b1");
    expect(stripe.create).toHaveBeenCalledWith(
      expect.objectContaining({ amount: 5600 }),
      { idempotencyKey: "cancel-refund-b1-5600" },
    );
    expect(out).toEqual({ refundId: "re_2", refundedNowCents: 5600, alreadyCents: 5600, overRefunded: false });
  });

  it("a retry that now calls for less: refunds nothing and reports the over-refund", async () => {
    stripe.list.mockResolvedValue({ data: [r("re_1", 11200)] });
    const out = await refundBookingToTarget("pi_1", 5600, "b1");
    expect(stripe.create).not.toHaveBeenCalled();
    expect(out).toEqual({ refundId: "re_1", refundedNowCents: 0, alreadyCents: 11200, overRefunded: true });
  });

  it("a zero target with nothing refunded makes no refund", async () => {
    const out = await refundBookingToTarget("pi_1", 0, "b1");
    expect(stripe.create).not.toHaveBeenCalled();
    expect(out).toEqual({ refundId: null, refundedNowCents: 0, alreadyCents: 0, overRefunded: false });
  });

  it("Stripe failures propagate so the caller leaves the booking unchanged", async () => {
    stripe.create.mockRejectedValue(new Error("stripe down"));
    await expect(refundBookingToTarget("pi_1", 5600, "b1")).rejects.toThrow("stripe down");
    stripe.list.mockRejectedValue(new Error("list down"));
    await expect(refundBookingToTarget("pi_1", 5600, "b1")).rejects.toThrow("list down");
  });
});

describe("isRefundRace — two cancellations at once", () => {
  it("recognizes Stripe's idempotency conflict and nothing else", () => {
    expect(isRefundRace({ type: "StripeIdempotencyError" })).toBe(true);
    expect(isRefundRace({ rawType: "idempotency_error" })).toBe(true);
    expect(isRefundRace(new Error("stripe down"))).toBe(false);
    expect(isRefundRace(null)).toBe(false);
  });
});
