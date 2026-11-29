# Real crew listings — design (SOW v2 Addendum 1)

*2026-11-29 · authorized by the developer on the client's go-ahead (no extra fee, no signed
addendum) · scope record: `docs/SOW-V2-ADDENDUM-1-REAL-CREW-LISTINGS.md`*

## Problem

The directory is `apps/web/data/seed-crew.json`, 25 synthetic profiles. A crew account can only
take over one of them (`POST /api/claim`). B3 removes synthetic data before launch, which leaves an
empty directory and no way for a real crew member to list. This adds crew-created listings.

## Decisions taken as defaults (client defers; change any of these on request)

| Question (addendum §4) | Default |
|---|---|
| Does a new listing appear immediately, or after admin approval? | **Immediately** when the crew member publishes it. An admin can take a listing down and restore it. No approval queue. |
| Home ports and regions at launch | The twelve South Florida ports and seven regions already used by the seed. Chosen from a list, never typed (D-3: coarse location only). |
| Required fields | Display name, at least one role, home port, day rate. Everything else optional. |
| Listing rules crew must accept | None beyond the existing D-2 disclaimer at sign-up. Any further terms are the client's attorney's to supply. |

## Compliance constraints (docs/COMPLIANCE.md)

- **M-2** Crew type their own rates. No minimum, maximum, default, suggestion or comparison. The only
  bounds are technical (a positive whole-dollar amount that fits the database).
- **M-2 / P-4** Listings are never ranked or scored. Board order for real listings is by listing
  creation time, the same for every viewer; no field exists that could sort by quality.
- **M-3** Availability is the crew member's own calendar. Nothing assigns days.
- **D-1** No health or medical fields. Bio is free text, capped, rendered as plain text.
- **D-3** Location is a port and regions from fixed lists. No address, no coordinates.
- **V-1 / V-2** Credential documents stay keyed by profile id and stay admin-verified only; nothing
  in a listing can set `verified`.
- **M-1** All copy goes through `pnpm compliance:check`.
- **D-2** Disclaimer renders on every listing page, as today.

## Data model

Keep `CrewProfileClaim` as the ownership row (`profileId` ↔ `userId`, plus the Stripe account id).
Bookings, credential documents, payouts and account deletion are all keyed on it already, so none
of them change shape.

New table `crew_listing`:

| Column | Type | Notes |
|---|---|---|
| `id` | text, PK | the profile id (uuid); equals `CrewProfileClaim.profileId` |
| `ownerUserId` | text, unique | no FK to `user` — removed explicitly on account deletion |
| `displayName` | text | 2–60 chars |
| `roles` | text[] | 1–3 of `CrewRole` |
| `homePort` | text | one of `LISTING_PORTS` |
| `regions` | text[] | 0–4 of `LISTING_REGIONS` |
| `yearsExperience` | int | 0–60 |
| `fisheries` | text[] | 0–6 of `LISTING_FISHERIES` |
| `vesselExperience` | text[] | 0–5 of `LISTING_VESSELS` |
| `dayRateUsd` | int | crew-set (M-2) |
| `halfDayRateUsd`, `tournamentRateUsd` | int, nullable | crew-set, optional |
| `bio` | text | 0–600 chars |
| `openDates` | text[] | ISO days the crew member marked open; past days pruned on write |
| `published` | boolean | crew-controlled |
| `unlistedByAdminAt` | timestamp, nullable | admin take-down; overrides `published` |
| `createdAt`, `updatedAt` | timestamp | |

The migration only adds a table, so the code that is live before it deploys is unaffected.

Availability shown to the public is derived, never stored: a day is `BOOKED` if a booking for the
listing in a non-cancelled state covers it, else `OPEN` if it is in `openDates`, else absent (the
strip renders absence as closed).

`stats.tripsCompleted` is derived from the listing's `PAID_OUT` bookings. No rating fields.

## One registry

New `apps/web/lib/crew-registry.ts` is the only place that knows where profiles come from:

- `listBoardProfiles()` — published, not-taken-down DB listings, plus the seed profiles while
  seed listings are on.
- `getProfile(id)` — one profile from either source, or null.
- Seed listings are on while `DECKBOOK_SEED_LISTINGS` is not `off`. Turning it off at cutover (B3)
  empties the synthetic board with no code change; `lib/launch-state.ts` reads the same switch.

Every current reader of the seed (`board-data`, directory, profile page, `bookings.ts`
`crewProfileById`, `booking-create`, `booking-view`, admin credentials page, claim route) moves to
the registry. `crewProfileById` becomes async.

A seed profile is labelled synthetic per profile (`synthetic: true` on the wire), so a mixed board
during testing labels only the synthetic rows.

## Server API (all session-gated; CREW accounts only for writes)

| Route | Purpose |
|---|---|
| `GET /api/listing` | the caller's own listing, or 404 |
| `POST /api/listing` | create (one per account; 409 if the account already drives a profile) — creates the listing and its claim in one transaction |
| `PATCH /api/listing` | edit fields |
| `POST /api/listing/publish` | `{ published: boolean }` |
| `PUT /api/listing/availability` | `{ openDates: string[] }` within the next 90 days |
| `POST /api/admin/listings/[id]/takedown` | `{ takenDown: boolean }`, admin allowlist only |

Validation is one Zod schema in `packages/types` (`CrewListingInput`), shared by web, API and
mobile. The rules live once in `apps/web/lib/crew-listings.ts`; routes and web actions are thin
wrappers, the same shape as `credential-service.ts` and `booking-create.ts`.

## Screens

- **Web** `/account/listing` — create/edit form, publish toggle, availability calendar (next 90
  days, tap a day to mark it open). Account page links to it; a crew account without a listing sees
  "Create your listing" as its primary action.
- **Mobile** `listing.tsx` reached from the Account tab — the same form and calendar, native.
- **Admin** `/admin/listings` — all listings with their state and a take-down / restore button.
  Aggregates and state only; no ranking, no performance columns.
- The seed-profile claim button (mobile profile screen) is removed; `POST /api/claim` stays only
  while seed listings are on, for the demo accounts.

## Account deletion

`prepareAccountDeletion` deletes the listing in the same transaction that deletes the claim. The
existing rule stands: bookings are kept, and a profile id with booking history is never handed to
another account (ids are generated per listing, so this now holds by construction).

## Out of scope

Profile photos; reviews or ratings; job posts; ranking or featured placement; moderation decisions;
identity checks beyond credential review; importing listings on someone's behalf; any legal text.

## Build order

1. Shared validation, table and migration, registry and listing service with unit tests.
2. Readers moved to the registry (board, directory, profile, bookings, admin credentials).
3. Listing API routes with route tests.
4. Web listing page and availability calendar; account page entry.
5. Admin listings page.
6. Mobile listing screen and calendar; claim button removed.
7. Account deletion; seed switch; end-to-end drive script; docs and audit row.

Each step ends green on `pnpm compliance:check`, `pnpm lint`, `pnpm test`, `pnpm build`.

## Status (11/29/2026)

All seven steps are built on branch `feat/real-crew-listings`. Test scripts:
`scripts/e2e-listing-drive.mjs` (API, 32 checks), `scripts/browser-listing-drive.mjs` (web page,
23), `scripts/browser-admin-listings-drive.mjs` (admin, real admin session, 16),
`scripts/browser-mobile-listing-drive.mjs` (mobile screen through its web build, 19),
`scripts/e2e-account-deletion-drive.mjs` (deletion incl. a listing owner, 68).
Open: a device pass of the mobile screen, the design review, and the merge.

## Verification

- Unit tests for validation, derived availability, the registry merge and every guard.
- A local end-to-end drive (same pattern as `scripts/e2e-account-deletion-drive.mjs`): create,
  edit, publish, appear on the board and API, get booked in Stripe test mode, take down, restore,
  delete account.
- A device pass for the mobile screens — needs a person with a phone.
