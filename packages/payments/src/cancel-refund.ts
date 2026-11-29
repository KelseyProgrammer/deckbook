import { stripeClient } from "./stripe";

/* Cancellation refunds that stay correct when refund tiers are not all 100%
   (SOW v2 B2). Stripe is the record of what has been refunded on a payment — the
   same stance as releaseCrewPayout. The old path used one fixed idempotency key per
   booking with whatever amount the current tier gave; that is only safe while every
   tier is a full refund. With differing tiers it had two failure modes:
     - a retry that called for a different amount (another cancel outcome after a
       lost write, or a tier change between attempts) was rejected by Stripe for 24
       hours — the cancellation was stuck; and
     - once that key expired, the retry issued a SECOND refund on top of the first.
   Here every attempt first reads the payment's refunds and only ever refunds the
   difference up to the target. It never refunds twice for the same outcome, never
   refunds more than the target, and never tries to take a refund back.

   What the target IS for each cancel outcome is policy (refund-tiers.ts), set by the
   client — nothing in this file decides an amount. */

type ExistingRefund = { id: string; amount: number; status?: string | null };

export type RefundPlan = {
  /** Cents to refund now. 0 = nothing to do. */
  createCents: number;
  /** Cents Stripe already shows refunded on this payment. */
  alreadyCents: number;
  /** The newest existing refund, to record when nothing new is created. */
  adoptId: string | null;
  /** More was already refunded than this outcome calls for. Nothing is reversed;
      the caller logs it for the operator. */
  overRefunded: boolean;
};

const counts = (r: ExistingRefund) => r.status !== "failed" && r.status !== "canceled";

/** Pure: given the target and the refunds Stripe lists (newest first), what to do. */
export function planCancelRefund(targetCents: number, existing: ExistingRefund[]): RefundPlan {
  const live = existing.filter(counts);
  const alreadyCents = live.reduce((sum, r) => sum + r.amount, 0);
  return {
    createCents: Math.max(0, targetCents - alreadyCents),
    alreadyCents,
    adoptId: live[0]?.id ?? null,
    overRefunded: alreadyCents > targetCents,
  };
}

export type CancelRefundResult = {
  /** The refund to record on the booking: the one just created, else the newest
      existing one, else null when nothing has ever been refunded. */
  refundId: string | null;
  refundedNowCents: number;
  alreadyCents: number;
  overRefunded: boolean;
};

/** Bring the refunds on a booking's payment up to `targetCents`.
    The idempotency key includes how much was already refunded when we looked, so:
    two identical attempts at once collapse into one refund; a later top-up gets a
    fresh key and is never blocked by an earlier attempt; and two DIFFERENT amounts
    racing from the same starting point are refused by Stripe (see isRefundRace)
    instead of both going through. Throws on any Stripe failure — the caller must
    leave the booking unchanged so the cancellation can be retried. */
export async function refundBookingToTarget(
  paymentIntentId: string,
  targetCents: number,
  bookingId: string,
): Promise<CancelRefundResult> {
  const listed = await stripeClient().refunds.list({ payment_intent: paymentIntentId, limit: 100 });
  const plan = planCancelRefund(targetCents, listed.data);
  if (plan.createCents === 0) {
    return { refundId: plan.adoptId, refundedNowCents: 0, alreadyCents: plan.alreadyCents, overRefunded: plan.overRefunded };
  }
  const refund = await stripeClient().refunds.create(
    {
      payment_intent: paymentIntentId,
      amount: plan.createCents,
      metadata: { bookingId, purpose: "cancellation" },
    },
    { idempotencyKey: `cancel-refund-${bookingId}-${plan.alreadyCents}` },
  );
  return { refundId: refund.id, refundedNowCents: plan.createCents, alreadyCents: plan.alreadyCents, overRefunded: false };
}

/** Stripe refused a refund because another attempt with a different amount holds
    the same key: two cancellations of one booking raced. Nothing was refunded by
    THIS attempt; the caller should report the booking as changed. */
export function isRefundRace(err: unknown): boolean {
  const e = err as { type?: unknown; rawType?: unknown } | null;
  return e?.type === "StripeIdempotencyError" || e?.rawType === "idempotency_error";
}
