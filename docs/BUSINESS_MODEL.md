# BUSINESS_MODEL.md — decision record (status: payment decisions made 12/17/2026, see the last section; the rest recommended, not final)

## Recommendation for v1
- Free crew listings (always — supply side must be frictionless in a small industry).
- Free boat browsing + job posts.
- **12% take rate on booked jobs**, itemized (e.g. boat pays rate + fee, or fee split — model both in Stripe test mode and pick one).
- Escrow via Stripe Connect: fund at booking, payout after trip + 48h dispute window.

## The leakage problem (be honest with the client)
Sportfishing hiring is relationship-driven and repeat-heavy. Expect first-booking-then-direct behavior.
Counter with value, not policing (COMPLIANCE.md P-4): escrow protection, cancellation cover
(weather matters enormously here), verified credentials, and reviews that only accrue on-platform.

## Back-pocket revenue (post-validation)
- Boat subscription: priority access to top crew in tournament season, saved crew lists, multi-boat programs.
- Featured crew placement during peak season (careful: never pay-to-rank over safety credentials).
- Verified-COI insurance tier (D-4 upgrade).

## Open questions for the client
1. Launch region — single fishery first (e.g. South Florida) beats national. Density wins in marketplaces.
2. Fee side: boat-pays, crew-pays, or split? (Recommend boat-pays-most; protect crew take-home.)
3. Tournament season dynamics: surge demand, multi-day bookings, team continuity — v1 or v2?

## Payment decisions — 12/17/2026

Made by the developer on 12/17/2026. The client told the developer these were the developer's to
make; that was said in conversation and there is no written confirmation yet, so the matching rows
in `docs/GO-LIVE-CHECKLIST.md` stay open. The attorney reviewing the legal drafts can still change
any of this (G-1).

1. **Fee: 12%, paid by the boat on top of the crew rate.** Crew receive their full rate (M-2), and
   the fee is itemized (P-3). This is what `packages/types/src/booking-pricing.ts` already does.
2. **Refunds: the schedule in the Cancellation Policy draft** (percentages are of the crew rate).

   | Who cancels | When | Boat gets back | Crew gets |
   |---|---|---|---|
   | Boat | 72+ hours before a day trip, or 7+ days before a multi-day trip | 100% | nothing |
   | Boat | 24–72 hours before a day trip, or 72 hours–7 days before a multi-day trip | 50% | 50% |
   | Boat | later than that | nothing | 100% |
   | Boat | within 24 hours of booking, trip more than 7 days out | 100% plus the fee | nothing |
   | Crew | any time | 100% plus the fee | nothing |
   | Weather or safety call | before the trip starts | 100% | nothing |

   The platform fee is kept when the boat cancels outside the grace period or for weather. Stripe
   does not return its processing charge on a refund, so returning the fee would lose money on each
   cancellation. For weather, the draft's alternative of paying crew 25% on a late call was not
   taken: nobody should lose money over a decision not to sail.
3. **The unrefunded part goes to the crew member** as a cancellation fee for holding the date. The
   platform never keeps it.

**Not built yet (P-2).** The app refunds 100% including the fee on every cancellation
(`packages/payments/src/refund-tiers.ts`, all three values 1.0) and stays that way until the
schedule exists in code: a start time on bookings, refunds by notice given, the fee handled
separately from the crew rate, and the cancellation payment to crew. No value goes below 1.0 before
the payment to crew exists — the unrefunded part would otherwise sit in the platform's Stripe
balance. Whether that build is inside SOW v2 has not been decided.
