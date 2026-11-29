import { describe, expect, it } from "vitest";
import { isRefundRace, refundBookingToTarget } from "./cancel-refund";
import { stripeClient } from "./stripe";

/* Opt-in check against the REAL Stripe API in TEST MODE — the unit tests mock Stripe,
   and this is money logic, so the assumptions about Stripe's behaviour are checked
   for real: listing refunds by payment, partial refunds, top-ups, and what Stripe
   does when two different amounts race under one idempotency key.

   Skipped unless explicitly requested with a test-mode key:
     cd packages/payments && RUN_STRIPE_LIVE_TESTS=1 \
       node --env-file=../../.env.local node_modules/vitest/vitest.mjs run src/cancel-refund.live.test.ts
   It creates two small test-mode payments with Stripe's built-in test card. */

const key = process.env.STRIPE_SECRET_KEY ?? "";
const enabled = process.env.RUN_STRIPE_LIVE_TESTS === "1" && key.startsWith("sk_test_");

async function paidTestPayment(): Promise<string> {
  const intent = await stripeClient().paymentIntents.create({
    amount: 11200,
    currency: "usd",
    payment_method: "pm_card_visa",
    confirm: true,
    automatic_payment_methods: { enabled: true, allow_redirects: "never" },
    metadata: { purpose: "deckbook cancel-refund live test (synthetic)" },
  });
  expect(intent.status).toBe("succeeded");
  return intent.id;
}

async function refundedCents(paymentIntentId: string): Promise<number> {
  const listed = await stripeClient().refunds.list({ payment_intent: paymentIntentId, limit: 100 });
  return listed.data.filter((r) => r.status !== "failed" && r.status !== "canceled").reduce((n, r) => n + r.amount, 0);
}

describe.skipIf(!enabled)("cancel refunds against Stripe test mode", () => {
  it("partial refund, repeat, top-up and over-target all behave as planned", async () => {
    const pi = await paidTestPayment();
    const booking = `live-${Date.now().toString(36)}`;

    const first = await refundBookingToTarget(pi, 5600, booking);
    expect(first).toMatchObject({ refundedNowCents: 5600, alreadyCents: 0, overRefunded: false });
    expect(await refundedCents(pi)).toBe(5600);

    const repeat = await refundBookingToTarget(pi, 5600, booking);
    expect(repeat).toMatchObject({ refundId: first.refundId, refundedNowCents: 0, alreadyCents: 5600 });
    expect(await refundedCents(pi)).toBe(5600);

    const topUp = await refundBookingToTarget(pi, 11200, booking);
    expect(topUp).toMatchObject({ refundedNowCents: 5600, alreadyCents: 5600, overRefunded: false });
    expect(await refundedCents(pi)).toBe(11200);

    const less = await refundBookingToTarget(pi, 5600, booking);
    expect(less).toMatchObject({ refundedNowCents: 0, alreadyCents: 11200, overRefunded: true });
    expect(await refundedCents(pi)).toBe(11200);
  }, 60_000);

  it("two different amounts racing from the same starting point: exactly one refund goes through", async () => {
    const pi = await paidTestPayment();
    const booking = `live-race-${Date.now().toString(36)}`;

    const outcomes = await Promise.allSettled([
      refundBookingToTarget(pi, 5600, booking),
      refundBookingToTarget(pi, 11200, booking),
    ]);
    const won = outcomes.filter((o) => o.status === "fulfilled");
    const lost = outcomes.filter((o): o is PromiseRejectedResult => o.status === "rejected");
    expect(won).toHaveLength(1);
    expect(lost).toHaveLength(1);
    expect(isRefundRace(lost[0].reason)).toBe(true);

    const total = await refundedCents(pi);
    expect([5600, 11200]).toContain(total);
    expect(total).toBe((won[0] as PromiseFulfilledResult<{ refundedNowCents: number }>).value.refundedNowCents);
  }, 60_000);
});
