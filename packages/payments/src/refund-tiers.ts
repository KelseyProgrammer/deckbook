/** Cancellation refund tiers (G-1): v1 placeholders — real tiers are attorney+client
    input. Code only ever reads this config; nothing else hardcodes percentages.
    The refund mechanics (cancel-refund.ts) are safe for any value from 0 to 1, so
    setting the client's tiers is a change to the three numbers below and nothing else.
    NOT decided anywhere in code: what happens to the part of a payment that a
    partial tier does not refund. Today a cancelled booking is closed and never pays
    out, so that part stays in the platform's Stripe balance. Who it belongs to is
    cancellation policy — the client's decision, to be built once they make it. */

export const CANCEL_STATES = ["CANCELLED_WEATHER", "CANCELLED_BOAT", "CANCELLED_CREW"] as const;
export type CancelState = (typeof CANCEL_STATES)[number];

export const REFUND_TIERS: Record<CancelState, number> = {
  CANCELLED_WEATHER: 1.0,
  CANCELLED_BOAT: 1.0,
  CANCELLED_CREW: 1.0,
};

export function isCancelState(state: string): state is CancelState {
  return (CANCEL_STATES as readonly string[]).includes(state);
}

/** Whole cents, clamped to [0, totalCents]. */
export function refundCentsFor(target: CancelState, totalCents: number): number {
  const cents = Math.round(totalCents * REFUND_TIERS[target]);
  return Math.max(0, Math.min(totalCents, cents));
}
