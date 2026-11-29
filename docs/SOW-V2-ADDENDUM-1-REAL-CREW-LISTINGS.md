# DECKBOOK — SOW No. 2, Addendum 1: Real Crew Listings

> **Scope record, 11/29/2026.** Prepared by Ament Home & Tech Services, LLC for DECKBOOK LLC under
> SOW v2 Section 5.iii. The developer authorized this work on 11/29/2026 on the client's go-ahead,
> at no additional fee and without a signed addendum; the build was completed on 11/29/2026 and is awaiting a device check and deployment (design:
> `docs/superpowers/specs/2026-11-29-real-crew-listings-design.md`). The signature block is kept
> for the parties' use if they want it. Tracked as scope decision 1 in `docs/SOW-V2-AUDIT.md`. The signed SOW v2 is
> the source of truth for every price and term; this addendum adds scope and changes no fee.

## 1. Why this is needed

The directory today is 25 sample profiles. A crew member who signs up can only take over one of
those samples; there is no way to create a listing of their own. SOW v2 item B3 removes sample data
from production before launch, which would leave the directory empty with no way to fill it. This
addendum adds the missing piece: crew create and manage their own listing. It is new scope under
SOW v2 Section 5.iii and is required before go-live.

## 2. Scope

| # | Work | Est. hours |
|---|---|---|
| 1 | Store listings in the database (replacing the sample file), keeping existing bookings and credential documents attached to the right listing | 4–6 |
| 2 | Create and edit a listing on the website: name, roles, home port, regions, years of experience, fisheries, vessel experience, day / half-day / tournament rates, short bio | 6–9 |
| 3 | The same create and edit screens in the mobile app | 8–12 |
| 4 | Availability calendar on web and mobile: crew mark days open or unavailable; booked days fill in from their bookings | 6–10 |
| 5 | Directory, profile pages, booking flow and the mobile board read real listings; crew can publish or take down their listing; one listing per crew account; the sample-profile takeover flow is retired | 6–9 |
| 6 | Admin screen to take down or restore a listing (the tool only; DECKBOOK decides when to use it) | 2–3 |
| 7 | Account deletion removes the listing; credential documents stay attached to the crew member's own listing | 2–3 |
| 8 | Testing, phone checks, wording review against the compliance rules, deployment | 6–9 |
| | **Total (estimated)** | **40–61** |

Built to the platform's existing rules: crew set their own rates, with no minimums, maximums or
suggested prices (M-2); listings are never ranked or scored (M-2, P-4); location stays at port and
region level (D-3); no health or medical fields (D-1).

## 3. Not included

- Profile photos (can be quoted separately, roughly 6–10 hours).
- Reviews or ratings, job posts, and any ranking or "featured" placement.
- Reviewing or moderating listing content. The platform provides the take-down tool; DECKBOOK or
  its designee makes the decisions.
- Identity checks beyond the existing credential review.
- Entering or importing listings on behalf of crew.
- Legal wording. Any listing rules or acceptable-content terms come from DECKBOOK's attorney.

## 4. What DECKBOOK provides

1. A decision on whether a new listing appears on the board immediately or only after an admin
   approves it.
2. The list of home ports and regions for launch.
3. Confirmation of which listing fields are required and which are optional.
4. Any listing rules crew must agree to, from DECKBOOK's attorney, if wanted.

## 5. Deliverable and acceptance

Delivered through the existing repository. Accepted when:

- a new crew account can create, edit, publish and take down its own listing on web and on mobile;
- the listing appears in the directory and can be booked end to end in test mode;
- an admin can take down and restore a listing;
- the directory works with all sample profiles removed.

Review period and warranty are as in SOW v2 Section 4.

## 6. Fee

**No additional fee.** This work is performed within the fixed fees already agreed in SOW v2
Section 7.i (Part A $1,000 + Part B $700 = **$1,700 total**). The total owed under SOW v2 does not
change, and the SOW v2 payment schedule (Section 7.ii) applies as written. Third-party costs remain
billed directly to DECKBOOK under SOW v2 Section 7.iv.

## 7. Timing

About three weeks from written approval and receipt of the items in Section 4. The mobile screens
reach users with the next app build, so this work should finish before the app is submitted to the
stores (A5).

## 8. Terms

All other terms of SOW v2 apply.

| | Name | Signature | Date |
|---|---|---|---|
| Developer — Ament Home & Tech Services, LLC | Christopher Ament, Owner | | |
| Client — DECKBOOK LLC | Andrew Kennedy, Owner | | |
