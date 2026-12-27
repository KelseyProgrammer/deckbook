# GO-LIVE-CHECKLIST.md — DECKBOOK

> **DRAFT 11/28/2026 — not signed.** SOW v2 item B5: "written checklist signed off before the first
> real user." Nothing here is a legal conclusion; items marked **Client** are the client's to decide
> or supply (SOW v2 §6.i). Work status lives in `docs/SOW-V2-AUDIT.md`; this file is the gate.
>
> **The rule:** no real user signs up, and no live Stripe key is set, until every item in Sections
> 1–5 is ticked and Section 7 is signed. An item may only be waived by the client in writing; record
> the waiver in the Evidence column.

How to use: tick the box, fill in the date and where the proof is (a commit, a screenshot, an email
date, a Stripe id). "Dev" is the developer; "Client" is DECKBOOK LLC.

## 1. Client decisions and documents received (in writing)

| ✓ | Item | Owner | Date | Evidence |
|---|---|---|---|---|
| ☐ | Written confirmation that the client has taken legal advice on the delayed payout mechanism and elects to go live (SOW §6.i). **No live keys before this.** | Client | | |
| ☐ | Attorney-approved Terms of Service | Client | | |
| ☐ | Attorney-approved Privacy Policy, at a public URL | Client | | |
| ☐ | Attorney-approved booking agreement | Client | | |
| ☐ | Attorney-approved cancellation policy | Client | | |
| ☐ | Cancellation refund tiers (weather, boat, crew) | Client | | |
| ☐ | Final platform fee rate and which side pays it | Client | | |
| ☐ | Admin email addresses | Client | | |
| ☐ | Support contact (email or web page) | Client | | |
| ☐ | Account deletion policy confirmed: credential documents deleted immediately; a failed Stripe account close does not block deletion; privacy-policy line covering retained booking rows and the deletion record | Client | | |
| ☐ | Wording of the D-2 disclaimer under the DECKBOOK name confirmed | Client | | |
| ☐ | Decision on real crew listings (scope item 1 in the audit doc) — without it the directory is empty once synthetic data is removed | Client | | |
| ☐ | Decision on scheduled payout release (scope item 2) | Client | | |
| ☐ | Decision on chargeback / failed-transfer webhooks and admin MFA (scope item 4) | Client | | |

## 2. Payments — Stripe live mode (B1)

| ✓ | Item | Owner | Date | Evidence |
|---|---|---|---|---|
| ☑ | Client's Stripe account activated for live payments; developer access granted | Client | 12/23/2026 | The DECKBOOK LLC Stripe account shows charges and payouts switched on and nothing outstanding (read-only look, 12/23/2026); the developer is an administrator on it. Nothing has been changed on the live account and no live key is in use: the site runs on that account's sandbox. Not confirmed: whether the Connect platform profile has been accepted on the live account — the client's decision |
| ☐ | Live secret key, publishable key and webhook signing secret set on the production host only (never in the repo, never on Preview) | Dev | | |
| ☐ | Live webhook endpoint registered for `/api/stripe/webhook` (`checkout.session.completed`) | Dev | | |
| ☑ | Live/test key-mismatch guard in place: the build fails and Stripe calls are refused on mixed key modes (built 11/28/2026, `packages/payments/src/key-mode.mjs`) | Dev | 12/23/2026 | Unit tests in `packages/payments/src/key-mode.test.ts`; the build step `scripts/check-stripe-keys.mjs` ran on the 12/23/2026 production deploy with the client's sandbox keys and passed as test mode. Never exercised with real live keys — that happens at cutover |
| ☐ | `STRIPE_LIVE_MODE=confirmed` set on production only, and only after the written confirmation in Section 1 — live keys are refused without it | Dev | | |
| ☐ | No "synthetic" or "test mode" label showing on the home page, footer or a profile (they are derived from the seed registry and the publishable key, so this confirms both really changed; stale demo wording was removed 11/28/2026) | Dev | | |
| ☐ | One crew member completes live Stripe onboarding; transfers capability active | Dev + Client | | |
| ☐ | One live booking: funds held → trip complete → 48-hour window → payout, visible in the client's Stripe account, using a small real amount funded by the client (SOW §2.i B1) | Dev + Client | | |
| ☐ | One live refund completes, visible in the client's Stripe account | Dev + Client | | |
| ☑ | Refund handling is safe for partial tiers (done 11/29/2026, checked against Stripe test mode) | Dev | 11/29/2026 | Pull request #16 (`9941292`): a cancellation refunds up to a target amount using Stripe's own record of what was already refunded. Checked against Stripe test mode on 11/29/2026 |
| ☐ | Decision on what happens to the part of a payment a partial refund tier does not return (to the crew member, kept by the platform, or split) — nothing in the product moves that money today | Client | | |

## 3. Legal documents in the product (B2)

| ✓ | Item | Owner | Date | Evidence |
|---|---|---|---|---|
| ☐ | Terms, Privacy Policy, booking agreement and cancellation policy shown in web and mobile, text exactly as supplied (pasted into `apps/web/lib/legal-documents.ts` with the client's version identifier; mechanism built 11/29/2026) | Dev | | |
| ☐ | Client has said which documents are agreed to at sign-up, and whether acceptance records are kept when an account is deleted | Client | | |
| ☐ | Sign-up records acceptance with document version and timestamp; a new sign-up demonstrates it | Dev | | |
| ☐ | Refund tiers and fee rate set to the written decision (`packages/payments/src/refund-tiers.ts`, `packages/types/src/booking-pricing.ts`) | Dev | | |
| ☐ | D-2 disclaimer present at sign-up, on every profile and in the booking flow | Dev | | |
| ☐ | Privacy policy and support links reachable in web footer, mobile Account tab, sign-in and sign-up | Dev | | |
| ☐ | `pnpm compliance:check` green on the release commit (M-1) | Dev | | |

## 4. Production hardening (B3)

| ✓ | Item | Owner | Date | Evidence |
|---|---|---|---|---|
| ☐ | Development-only trusted origins removed (`exp://`, `localhost`, demo host) in `apps/web/lib/auth.ts` | Dev | | |
| ☐ | Production admin allowlist (`ADMIN_EMAILS`) set to the client's addresses only | Dev | | |
| ☑ | Preview deployments no longer use the production database (guard in code since 11/29/2026; confirm on a preview build that a data page errors and the logs show the stand-in address) | Dev | 12/26/2026 | Preview build of pull request #33: `/directory` returned 500 and its log shows the guard's notice and a connection attempt to the stand-in address `127.0.0.1:1`, not the database host; `/api/health` returned 503. The database variables are still assigned to Preview on Vercel — the guard in `packages/db/src/datasource.ts` is the protection |
| ☐ | Database backups on, and one restore rehearsed (see `docs/RUNBOOK.md` §4) | Dev | | |
| ☑ | Error monitoring live and a test error received | Dev | 12/7/2026 | Sentry (developer's account, through Vercel; resource `sentry-red-drum`, production only). Test report sent from `/admin/monitoring` and seen in Sentry as issue SENTRY-RED-DRUM-2 |
| ☑ | Uptime alerting live and a test alert received | Dev | 12/7/2026 | Monitor live in Sentry on `GET /api/health` (every minute, 5-second timeout) and passing. Sentry's alert email was received by the developer on 12/7/2026 |
| ☐ | Support contact wired into web and mobile | Dev | | Web footer live 12/7/2026 (pull request #22). Still open: the Contact support row in the mobile Account tab has not been checked on a phone, and the address is the developer's stand-in until the client supplies one (Section 1) |
| ☐ | A real crew member can create, publish and manage their own listing on web and mobile (built 11/29/2026; mobile screen checked on a phone) | Dev | | Web live 11/29/2026 (pull request #13). Still open: the mobile screen has not been checked on a phone |
| ☐ | Synthetic seed profiles switched off (`DECKBOOK_SEED_LISTINGS=off` on production); demo accounts, `e2e-*` and `probe-*` accounts and their bookings removed from production | Dev | | |
| ☐ | Demo passwords that appear in scripts and docs no longer open any production account | Dev | | |
| ☐ | Credential documents stored in a client-owned private bucket; an object URL without a signature is refused | Dev | | |
| ☐ | Test-mode credential documents removed from the production bucket (orphan sweep, dry-run first) | Dev | | |
| ☐ | `BETTER_AUTH_SECRET` set on production and unique to it | Dev | | |
| ☐ | Each item in this section demonstrated to the client (SOW §4.i) | Dev + Client | | |

## 5. Accounts and ownership (B4)

| ✓ | Item | Owner | Date | Evidence |
|---|---|---|---|---|
| ☑ | Hosting (Vercel) in a client-owned account; client logs in as owner | Client + Dev | 12/19/2026 | Both projects (`deckbook-web`, `deckbook-demo`) transferred to the client's Vercel team `DECKBOOK` (Pro plan; client is Owner, developer is Member). All 37 settings, the site addresses and the GitHub link came across; every address checked after the move |
| ☐ | Database (Neon) in a client-owned account; client logs in as owner | Client + Dev | | Not yet: the database stayed on the developer's Vercel account when the projects moved 12/19/2026 (the site uses copied connection values) |
| ☐ | File storage (Cloudflare R2) — client logs in as owner | Client + Dev | | |
| ☐ | Mobile build service (Expo/EAS) in a client-owned account | Client + Dev | | |
| ☐ | Source repository in a client-owned account | Client + Dev | | |
| ☑ | Domain registered to the client and pointed at production | Client + Dev | 12/19/2026 | `deckbook.site` pointed at production 12/16/2026 (`www` is the main address). Registration moved to the client's Vercel team `DECKBOOK` 12/19/2026, approved by the client; DNS records came with it and every address was checked after. Client to confirm the registrant contact details shown in Vercel are the company's. The credential bucket's CORS list must include `https://www.deckbook.site` before browser uploads work there (`docs/STORAGE-SWAP.md`) |
| ☐ | Developer keeps the admin access needed to operate each account | Client | | |
| ☐ | Contacts table in `docs/RUNBOOK.md` §7 filled in | Dev + Client | | |

## 6. Store release (Part A) — required before public download, not before the first web user

| ✓ | Item | Owner | Date | Evidence |
|---|---|---|---|---|
| ☐ | In-app account deletion live on web and mobile (web live 11/28/2026; mobile ships in the next store build) | Dev | | |
| ☐ | Production iOS build on TestFlight; sign-in survives the return from Stripe Checkout on the standalone build | Dev | | |
| ☐ | Encryption declaration (HTTPS and system keychain only) and privacy-manifest data-collection entries confirmed against the privacy policy | Client | | |
| ☐ | Production Android build in Play closed testing; date-picker Cancel checked on a device | Dev | | |
| ☐ | Store listings, privacy labels, Data safety form, reviewer account and notes approved by the client | Dev + Client | | |
| ☐ | App submitted to both stores; responses and resubmissions for up to 3 review rounds per store (SOW §2.i A5) | Dev | | |
| ☐ | Part B accepted before either store listing is released to the public (SOW §2.i sequencing), unless the client directs otherwise in writing | Client | | |

## 7. Sign-off

Go-live day checks, run by the developer on the production site immediately before sign-off:

| ✓ | Check | Result |
|---|---|---|
| ☐ | Home page and directory load; no synthetic profiles shown | |
| ☐ | New sign-up works and records document acceptance | |
| ☐ | `/admin/credentials` and `/admin/metrics` open for an allowlisted admin and refuse everyone else | |
| ☐ | Stripe dashboard is in live mode and shows the webhook endpoint healthy | |
| ☐ | Monitoring and uptime dashboards green | |
| ☐ | Latest database backup timestamp noted | |

By signing, the client confirms the items above are complete or waived in writing, and authorizes
opening DECKBOOK to real users.

| | Name | Signature | Date |
|---|---|---|---|
| Client — DECKBOOK LLC | | | |
| Developer — Ament Home & Tech Services, LLC | | | |

Waivers and open items carried past go-live (each with the client's written approval date):

1. 
