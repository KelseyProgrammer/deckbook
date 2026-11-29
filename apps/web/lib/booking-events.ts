import "server-only";
import { prisma } from "@deckbook/db";
import { isCancelState, isRefundRace, refundBookingToTarget, refundCentsFor } from "@deckbook/payments";
import { canTransition, transition, type BookingEvent, type BookingState } from "@deckbook/types";
import { partyRoleFor, type PartyRole } from "./bookings";

export type UserEvent = Exclude<
  BookingEvent["type"],
  "PAYOUT_SCHEDULED" | "DISPUTE_WINDOW_ELAPSED" | "ESCROW_CONFIRMED"
>;

/** Which side may fire which event. TRIP_START/TRIP_COMPLETE are attestations either
    party may record — never supervision (M-3). */
export const EVENT_SIDES: Record<UserEvent, PartyRole[]> = {
  CREW_ACCEPT: ["CREW"],
  CREW_DECLINE: ["CREW"],
  CANCEL_BOAT: ["BOAT"],
  CANCEL_CREW: ["CREW"],
  CANCEL_WEATHER: ["BOAT", "CREW"],
  TRIP_START: ["BOAT", "CREW"],
  TRIP_COMPLETE: ["BOAT", "CREW"],
};

const TIMESTAMPS: Partial<Record<UserEvent, "acceptedAt" | "fundsHeldAt" | "tripStartedAt">> = {
  CREW_ACCEPT: "acceptedAt",
  TRIP_START: "tripStartedAt",
};

/** Events the given role may fire from the given state right now. */
export function availableEventsFor(state: BookingState, role: PartyRole): UserEvent[] {
  return (Object.keys(EVENT_SIDES) as UserEvent[]).filter(
    (e) => EVENT_SIDES[e].includes(role) && canTransition(state, e),
  );
}

export type ApplyResult =
  | { ok: true; state: BookingState }
  | { ok: false; status: number; error: string };

/** The money-critical booking-event core (shared by the web action and the API route).
    Loads the booking, enforces the party+EVENT_SIDES gate, drives transition(),
    refunds-first on cancel, and CAS-writes. NO redirect/revalidate. */
export async function applyBookingEvent(
  userId: string, bookingId: string, event: UserEvent,
): Promise<ApplyResult> {
  const booking = await prisma.booking.findUnique({ where: { id: bookingId } });
  if (!booking) return { ok: false, status: 404, error: "Booking not found." };

  const role = await partyRoleFor(booking, userId);
  if (!role || !EVENT_SIDES[event]?.includes(role)) {
    return { ok: false, status: 403, error: "You can't take that action on this booking." };
  }

  const from = booking.state as BookingState;
  let next = transition(from, event);
  if (!next) return { ok: false, status: 409, error: "That action isn't available right now." };

  const data: Record<string, unknown> = { state: next };
  const stamp = TIMESTAMPS[event];
  if (stamp) data[stamp] = new Date();

  if (event === "TRIP_COMPLETE") {
    const completedAt = new Date();
    data.completedAt = completedAt;
    const windowState = transition(next, "PAYOUT_SCHEDULED");
    if (windowState) next = windowState;
    data.state = next;
  }

  if (isCancelState(next) || next === "PAID_OUT") data.closedAt = new Date();

  // Refund first, transition second: a failed refund throws out of here, leaving
  // state unchanged and the cancel retryable. The amount is whatever the tier config
  // gives for this outcome (policy, set by the client — refund-tiers.ts); the
  // mechanics are safe for any tier, not only 100% (payments/cancel-refund.ts):
  // Stripe's own record of the payment's refunds decides how much more to refund,
  // so a retry never refunds twice and never gets stuck behind an earlier attempt.
  // Called even when the target is zero, so a refund from an earlier lost attempt is
  // still found and recorded.
  if (isCancelState(next) && booking.stripePaymentIntentId && !booking.stripeRefundId) {
    const targetCents = refundCentsFor(next, booking.rateCents + booking.feeCents);
    let refund;
    try {
      refund = await refundBookingToTarget(booking.stripePaymentIntentId, targetCents, booking.id);
    } catch (err) {
      // Another cancellation of this booking, for a different amount, got there first.
      if (isRefundRace(err)) return { ok: false, status: 409, error: "The booking changed — refresh." };
      throw err;
    }
    if (refund.refundId) data.stripeRefundId = refund.refundId;
    if (refund.overRefunded) {
      // Nothing is taken back automatically. Ids only — no amounts, names or emails (D-1).
      console.error(
        `booking ${bookingId}: more was already refunded than ${next} calls for (refund ${refund.refundId}) — operator follow-up`,
      );
    }
  }

  const updated = await prisma.booking.updateMany({
    where: { id: bookingId, state: from }, // CAS
    data,
  });
  if (updated.count === 0) {
    if (data.stripeRefundId) {
      console.error(`booking ${bookingId}: refund ${data.stripeRefundId} issued but ${event} lost the state race`);
      await prisma.booking.update({ where: { id: bookingId }, data: { stripeRefundId: data.stripeRefundId } });
    }
    return { ok: false, status: 409, error: "The booking changed — refresh." };
  }
  return { ok: true, state: next as BookingState };
}
