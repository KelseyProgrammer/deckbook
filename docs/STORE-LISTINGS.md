# STORE-LISTINGS.md — DECKBOOK

> **DRAFT 11/29/2026 — for client approval (SOW v2 item A4). Nothing here has been submitted.**
> Listing text describes only what the app does today. It follows the platform's copy rules
> (`docs/COMPLIANCE.md`): marketplace vocabulary, "funds held" and "delayed payout" for the payment
> flow, no claim that DECKBOOK vets anyone's competence, no ratings or rankings (none exist).
> Character limits are the stores' own as of this draft; re-check them in App Store Connect and
> Play Console on submission day.

## 1. What the client still has to supply or decide

| # | Item | Why |
|---|---|---|
| 1 | Approval of the text in Sections 2 and 3 | SOW §6.i: timely approval of listing text and screenshots |
| 2 | A public privacy policy URL | Both stores refuse a submission without one |
| 3 | ~~A support contact (email or web page)~~ — set 12/7/2026 by the developer, for now: `Amenthomeandtechservices@gmail.com` (one setting, `apps/web/lib/support-contact.ts`). The client may replace it with their own | Required by both stores; also shown in the app |
| 4 | Answers for Sections 5 and 6, checked against the privacy policy | The privacy labels and Data safety form are declarations made in the client's name |
| 5 | Primary category choice (Section 2) | A positioning call |
| 6 | Whether the listing may name South Florida | Sets expectations about where crew are listed |

## 2. Apple App Store

| Field | Limit | Draft | Count |
|---|---|---|---|
| App name | 30 | `DECKBOOK: Sportfishing Crew` | 27 |
| Subtitle | 30 | `Find and book fishing crew` | 26 |
| Promotional text | 170 | `Mates, deckhands and licensed captains list their own services and rates. Boats book them, with payment held until the trip is done.` | 132 |
| Keywords | 100 | `mate,deckhand,captain,charter,boat,offshore,tournament,sailfish,swordfish,mahi,florida,keys,cook` | 96 |
| Primary category | — | Business (recommended) | |
| Secondary category | — | Sports | |
| Devices | — | iPhone only | |
| Price | — | Free | |

Keywords leave out words already in the name and subtitle (sportfishing, fishing, crew, book), which
Apple indexes anyway. Keyword tuning beyond this is app store optimization, which the SOW excludes.

**Description** (limit 4,000)

```
DECKBOOK is a directory and booking marketplace for sportfishing crew in South Florida.

FOR BOATS
• Browse the crew board: mates, deckhands, captains, second captains, engineers, cooks, stewardesses and sonar operators.
• Filter by role, home port and the date you need.
• See each crew member's own day rate, the trips they offer, their home port and the days they have marked open.
• See which credentials have had their documents reviewed by a DECKBOOK administrator, and which are self-reported.
• Send a booking request for a full day, half day, multi-day trip or tournament.
• Pay at booking. The crew rate and the platform fee are shown as separate lines before you pay.

FOR CREW
• Create your own listing and decide when it is on the board.
• Set your own rates. DECKBOOK never sets, suggests or limits them.
• Mark the days you are open on your own calendar.
• Accept or decline every request. Declining never counts against you.
• Upload credential documents such as a USCG license, STCW, TWIC or CPR and first aid card for review.
• Get paid out through Stripe after the trip.

HOW A BOOKING WORKS
1. The boat sends a request. The crew member accepts or declines.
2. The boat pays, and the funds are held.
3. Either party records the trip start and the trip complete.
4. After the trip there is a 48-hour review window, then the payout is released to the crew member.
Weather cancellation is its own outcome on every booking.

GOOD TO KNOW
• DECKBOOK is a directory and booking marketplace. We are not an employer, crewing agency, or vessel operator. Vessel owners are solely responsible for crew selection, vessel operation, and legal compliance including insurance.
• A reviewed credential means a DECKBOOK administrator checked that the document exists and matches the listing. It is not an assessment of skill.
• Payments are processed by Stripe. DECKBOOK does not store card, bank or tax details.
• You can delete your account in the app at any time from the Account tab.
```

**What's New** (first release): `First release.`

## 3. Google Play

| Field | Limit | Draft | Count |
|---|---|---|---|
| App name | 30 | `DECKBOOK: Sportfishing Crew` | 27 |
| Short description | 80 | `Find and book sportfishing crew. Crew set their own rates and open days.` | 72 |
| Category | — | Business | |
| Price | — | Free | |

**Full description** (limit 4,000): the same text as the App Store description in Section 2.

## 4. Screenshots

Taken from the production build on a real device or simulator once the directory holds real
listings (or clearly sample ones the client approves for marketing). No screenshot may show a
synthetic profile presented as a real person.

| # | Screen | Caption (draft) |
|---|---|---|
| 1 | Crew board with filters | `The crew board` |
| 2 | A crew profile with a reviewed credential | `Rates and credentials, up front` |
| 3 | Booking request with the itemized quote | `Request the days you need` |
| 4 | Booking ledger at "funds held" | `Payment held until the trip is done` |
| 5 | Crew listing screen with the open-days calendar | `Your rates. Your calendar.` |
| 6 | Crew bookings list with a request to accept or decline | `Accept or decline any request` |

Sizes to produce (re-check at submission): App Store — 6.9-inch iPhone portrait (1320 × 2868),
no iPad set because the app is iPhone only. Google Play — at least two phone screenshots, 9:16,
plus a 1024 × 500 feature graphic and the 512 × 512 icon (already generated in `assets/brand/`).

## 5. Apple privacy labels — worksheet

A factual inventory of what the app handles today, taken from the code. The client confirms each
row against the privacy policy before it is entered in App Store Connect.

| Data | Collected? | Linked to the user? | Used for | Notes from the code |
|---|---|---|---|---|
| Name | Yes | Yes | App functionality | Account name; crew listing name |
| Email address | Yes | Yes | App functionality | Sign-in |
| Password | Yes (stored hashed) | Yes | App functionality | Not a privacy-label category; listed for completeness |
| Photos or documents | Yes, crew only, when they choose to upload | Yes | App functionality | Credential documents, private storage, viewable by the uploader and admins |
| Other user content | Yes, crew only | Yes | App functionality | Listing details: roles, home port, regions, rates, bio, open days |
| Purchase history | Yes | Yes | App functionality | Booking records: dates, amounts, Stripe reference ids |
| Payment info (card, bank) | No — handled by Stripe | — | — | Card entry happens on Stripe's page; payout details are entered with Stripe |
| Precise or coarse device location | No | — | — | Home port is chosen from a list by the crew member |
| Contacts, health, browsing or search history | No | — | — | |
| Identifiers for advertising, usage analytics, diagnostics | No | — | — | No analytics, advertising or crash-reporting library is in the app. Since 12/7/2026 the SERVER reports its own failures to an error monitor (B3), with user details, IP address, cookies, headers and request contents never sent; nothing is collected from the device. The client confirms this row stays "No" against the privacy policy |
| Tracking across other companies' apps and sites | No | — | — | The privacy manifest declares no tracking |

Camera and photo-library access are requested only on the credential upload screen, with these
purpose strings: "DECKBOOK uses the camera to photograph your credential documents." and
"DECKBOOK uses your photo library to upload credential documents."

## 6. Google Play Data safety — worksheet

The same facts in Play's terms; the client confirms against the privacy policy.

| Question | Draft answer | Basis |
|---|---|---|
| Does the app collect or share user data? | Collects: yes. Shares: payment processing with Stripe only | Section 5 |
| Is data encrypted in transit? | Yes | The app talks to the API over HTTPS only |
| Can users request deletion? | Yes, in the app (Account tab → Delete account) and on the web | SOW v2 A1 |
| Personal info: name, email | Collected, required, app functionality and account management | |
| Photos and videos / Files and docs | Collected, optional, crew only, app functionality | Credential documents |
| Financial info: purchase history | Collected, required for bookings, app functionality | Booking records |
| Financial info: payment info | Not collected by the app | Stripe |
| Location, contacts, health, messages, web history | Not collected | |
| App activity, device IDs, diagnostics | Not collected from the app | Server-side error monitoring only (B3), no user or device data; client to confirm |

## 7. Review notes (draft, both stores)

```
DECKBOOK is a two-sided marketplace: crew list their services, boats book them.

Sign-in: use the two review accounts below (one boat, one crew). Account creation is also open.

Payments: bookings are for in-person services performed on a vessel, outside the app. Payment is
taken through Stripe Checkout in the device browser, not through in-app purchase, in line with
App Store Review Guideline 3.1.3(e) (goods and services consumed outside the app).

To see the main flow as a boat: Board tab → open a crew profile → Request → choose a date →
confirm the insurance attestation → Send. The request appears under Bookings.

To see the crew side: sign in with the crew account → Bookings → open the request → Accept or
Decline. Account tab → Your listing shows the listing and the open-days calendar.

Account deletion: Account tab → Delete account (Guideline 5.1.1(v)).

Camera and photo library are used only on the Credentials screen, to upload a credential document.

The app does not track users and contains no advertising.
```

**Review accounts — to create at submission, not before.** One boat and one crew account on
production with fresh passwords, the crew account holding a published listing and one open request
from the boat account. They must be clearly labelled as review accounts, must not reuse any
password that has ever been committed to the repository, and are removed after approval. If the
stores review while payments are still in test mode, the notes must say so and give Stripe's test
card; under the SOW the app is not released publicly until Part B (live payments) is accepted.

## 8. Before submission — checks that this draft cannot make

- Guideline numbers and screenshot sizes are from memory of the current store rules; confirm both
  against the live documentation on submission day.
- Every claim in the description must still be true of the build being submitted.
- The description's disclaimer paragraph must match the D-2 wording the client has confirmed.
- Age rating questionnaires (both stores): expected answers are "none" throughout — no user-to-user
  messaging, no user-generated public content beyond the listing fields, no gambling, no mature
  content. The client confirms.
