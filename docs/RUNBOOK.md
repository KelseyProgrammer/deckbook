# RUNBOOK.md — DECKBOOK

> **DRAFT 11/28/2026.** SOW v2 item B5: "a short runbook covering deploys, backups, and who to
> contact." It describes the system as it runs today (test mode, developer-held accounts). Lines
> marked **TO CONFIRM** are not yet true or not yet checked and must be settled before the go-live
> checklist (`docs/GO-LIVE-CHECKLIST.md`) is signed.
>
> DECKBOOK is a directory and booking marketplace. Operating it means running the software; credential
> review, dispute outcomes and customer support are decisions made by the client or the client's
> designee (SOW v2 §2.ii).

## 1. What runs where

| Piece | Service | Today | Notes |
|---|---|---|---|
| Web app + API | Vercel project `deckbook-web`, on the client's Vercel team `DECKBOOK` since 12/19/2026 | `https://www.deckbook.site` | Root directory `apps/web`. `deckbook.site` redirects to `www`. `https://deckbook-web.vercel.app` still serves the same deployment: the current preview APK and the Stripe test webhook call it (the demo proxy moved to the `www` address 12/16/2026), so do not remove or redirect it. `BETTER_AUTH_URL` (payment and payout return links) is the `www` address. |
| Browser demo of the mobile app | Vercel project `deckbook-demo`, on the client's Vercel team `DECKBOOK` since 12/19/2026 | `https://deckbook-demo.vercel.app` | Demo surface only; retire or keep off the production API at go-live. |
| Database | Neon Postgres, through the Vercel storage integration | one database | Variables are marked Sensitive and cannot be read back from the CLI. The database itself (resource `neon-bistre-umbrella`) is still on the developer's Vercel account: the 12/19/2026 project transfer copied the connection values but left the database behind, so it is no longer linked to the project in Vercel's Storage tab. It moves to the client as a separate step. |
| Credential documents | Cloudflare R2 bucket `credential-docs` | private, presigned access only | Client-side Cloudflare account. |
| Payments | Stripe (Connect, Express dashboards for crew) | **test mode** | Stripe holds identity, bank and tax data; the database holds ids only. |
| Mobile builds | Expo EAS project `@krixament/deckbook` | preview APK only | `com.deckbook.app`, scheme `deckbook://`. |
| Source | GitHub `KelseyProgrammer/deckbook` | `main` is production | CI: `.github/workflows/ci.yml`. |

Account ownership moves to the client under B4; update this table when it does.

## 2. Deploying

### Web and API

1. Work on a branch. Before merging, all four must pass locally or in CI:
   `pnpm compliance:check`, `pnpm lint`, `pnpm test`, `pnpm build`.
   (`apps/web` is not in strict TypeScript mode, so the build catches errors the tests do not.)
2. Open a pull request. CI runs the same four checks. Vercel builds a Preview.
3. Merge to `main`. Vercel builds and deploys production automatically.
4. Confirm: the deployment shows Ready in Vercel, the home page loads, and
   `/api/account/deletion` returns 401 when signed out.

**Database migrations** run during the production build only (`scripts/vercel-migrate.mjs` checks
`VERCEL_ENV=production`). A Preview build never migrates. A migration is applied before the new code
goes live, so write migrations that the previous code can also run against.

**Preview deployments have no database.** Vercel still hands Preview the production database
variables (the Neon integration assigns them to both environments), but the app refuses to use them
outside production (`packages/db/src/datasource.ts`). On a preview, the home page loads and any page
that needs data shows an error. To give previews real data, create a separate database or Neon
branch and set `PREVIEW_DATABASE_URL` for the Preview environment only; no code change is needed.
Optional second protection: in Vercel → Storage → the Neon database, untick Preview for this project.

**Fonts** are files in the repository (`apps/web/public/fonts/v1`, rules in `apps/web/app/fonts.css`).
The build downloads nothing for them. They are cached for a year, so a changed font goes in a new
`v2` folder with the paths updated — never replace a file in place.

### Rolling back the web app

- In Vercel → `deckbook-web` → Deployments, pick the last good deployment and choose
  **Instant Rollback** (or `vercel rollback <deployment-url>`).
- A rollback restores code only. It does not undo a migration. If the bad release included a
  migration, check that the older code works with the newer schema before rolling back; if it does
  not, fix forward with a new commit.
- After a rollback, production stays pinned until the next deploy is promoted. Merge the fix, then
  confirm production moved to it.

### Mobile

- Builds are made with EAS from `apps/mobile`: `eas build --profile production --platform ios|android`
  (`preview` builds an internal Android APK). The API host is baked in from `apps/mobile/eas.json`.
- A store build cannot be rolled back. A bad release is fixed by a new build and a new store review,
  or by fixing the API so the released app keeps working.
- **iOS config is ready (11/28/2026), no build made yet.** `apps/mobile/app.json` declares: iPhone
  only; no non-exempt encryption (the app uses HTTPS and the system keychain only); and a privacy
  manifest with no tracking and the required-reason API entries its dependencies use. If a
  dependency is added or upgraded, re-check its `PrivacyInfo.xcprivacy` and update the list.
- **First iOS build, once the client's Apple Developer organization account exists and the developer
  has admin access (A2):**
  1. `eas credentials --platform ios` — let EAS create the distribution certificate and provisioning
     profile in the client's team.
  2. Create the app record in App Store Connect for bundle id `com.deckbook.app`.
  3. Add the App Store Connect app id and the Apple team id under `submit.production.ios` in
     `apps/mobile/eas.json` (`ascAppId`, `appleTeamId`).
  4. `eas build --platform ios --profile production`, then `eas submit --platform ios --profile production`
     to send it to TestFlight.
  5. On the TestFlight build, re-check that sign-in survives the return from Stripe Checkout, and
     that the app icon renders (the `expo.icon` file has never been through a real build).
- **TO CONFIRM:** the encryption answer and the data-collection entries (privacy manifest and App
  Store privacy labels) are declarations made in the client's name — the client confirms them from
  the privacy policy (A4). Play submission steps are added once the Google account exists (A3).

### Browser demo

CLI only, by design. Follow `docs/WEB-DEMO.md` exactly — the export step wipes the deploy folder's
config, and a wrong API URL in the bundle breaks it for every visitor.

## 3. Secrets and settings

Stored only in the host's environment settings, never in the repository. Names only:

| Variable | Where | Purpose |
|---|---|---|
| `POSTGRES_PRISMA_URL`, `DATABASE_URL`, `DATABASE_URL_UNPOOLED` | Vercel (from Neon) | database |
| `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` | Vercel | sign-in sessions; the URL must equal the public site address |
| `STRIPE_SECRET_KEY`, `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`, `STRIPE_CONNECT_WEBHOOK_SECRET` | Vercel | payments; all three must be the same mode |
| `STRIPE_LIVE_MODE` | Vercel, production only | must be `confirmed` for live keys to work; unset in test mode |
| `S3_ENDPOINT`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `S3_BUCKET`, `S3_REGION`, `S3_FORCE_PATH_STYLE` | Vercel | credential document storage |
| `ADMIN_EMAILS` | Vercel | who may open `/admin/*`; these addresses cannot self-register |
| `SENTRY_DSN` or `NEXT_PUBLIC_SENTRY_DSN` | Vercel, production only | connection key for error monitoring; unset = monitoring off |
| `EXPO_PUBLIC_API_URL` | `apps/mobile/eas.json` | API host baked into mobile builds |

Changing a variable needs a redeploy to take effect. If the site address changes, also update
`BETTER_AUTH_URL`, the Stripe webhook endpoint, the bucket's CORS origins, the trusted origins in
`apps/web/lib/auth.ts`, and `eas.json`.

**If a secret leaks:** rotate it at the provider first (Stripe: roll the key; Cloudflare: new token;
Neon: reset the password), update the variable in Vercel, redeploy, then check the provider's logs
for use of the old value. Rotating `BETTER_AUTH_SECRET` signs every user out.

## 4. Backups and restore

| Data | Where the copy is | Status |
|---|---|---|
| Database (accounts, bookings, document records, deletion records) | Neon point-in-time restore | **TO CONFIRM:** retention window on the current plan, and one rehearsed restore |
| Credential documents | R2 bucket | **TO CONFIRM:** no second copy exists today; decide whether one is wanted. Deleted documents are meant to be gone (V-2), so a copy must honor deletions |
| Payments, refunds, payouts | Stripe | Stripe is the record of money movement; the database stores Stripe ids |
| Source code and history | GitHub, plus the developer's clone | — |
| Environment settings | Vercel only | **TO CONFIRM:** keep an offline list of variable names (this section) and where each value is issued |

**Restore, database (to rehearse before go-live):**
1. Stop new writes if possible (Vercel → pause the project, or roll back to a maintenance build).
2. In Neon, restore the branch to a time just before the incident, or create a new branch from that
   time and point the Vercel database variables at it.
3. Redeploy. Check sign-in, one booking page and `/admin/metrics`.
4. Reconcile against Stripe: any payment, refund or payout made after the restore point exists in
   Stripe but not in the database. List them from the Stripe dashboard and correct the booking rows
   by hand. Never re-send money from the app to "catch up".

**Restore, documents:** a missing object cannot be recreated; the crew member uploads again. A
document row without its object shows up in the orphan sweep (§5).

## 5. Routine operations

| Task | How | Who decides |
|---|---|---|
| Review uploaded credentials | `/admin/credentials` (allowlisted admins). Marking verified is the only way the verified seal appears (V-1) | Client or designee |
| Take a crew listing off the board, or restore it | `/admin/listings` (allowlisted admins). Taking down hides the listing from the board and its public page; the owner's details and bookings are untouched, and they see that it was taken down. Restore puts it back as they left it | Client or designee |
| Watch volumes and revenue | `/admin/metrics`. Aggregates only. Known gap: "Trip complete" reads 0 and "Paid out" is understated (scope item 5) | — |
| Payout release | Not scheduled. A payout releases when a party opens the booking after the 48-hour window. A booking nobody opens is not paid until someone does (scope item 2) | — |
| Account deletions | Users delete their own account in the app. Each leaves a row in `account_deletion_record`. A row with `stripeCloseState = FAILED` means the crew member's Stripe account was not closed — close it in the Stripe dashboard | Dev |
| Orphaned document files | `node --env-file=<env> scripts/sweep-orphan-credentials.mjs` — dry run by default, `--delete` to remove, never touches files under 24 hours old | Dev |
| Dependency and platform updates | Essential Upkeep under SOW §7.iii: security updates, changes required by Apple, Google, Stripe or Expo, yearly Expo SDK upgrade | Dev |
| Error reports | The monitoring service's inbox (Sentry). Server-side failures on the production deployment only: requests that throw, and every "operator follow-up" line the code logs. Reports carry no user details, IP address, cookies, headers, request contents or query strings (`apps/web/lib/monitoring.ts`). `/admin/monitoring` shows whether monitoring is on and sends a test report | Dev |
| Uptime | The uptime monitor calls `GET /api/health` (200 `{ ok: true }` when the site reaches its database, 503 when it does not) | Dev |
| Monthly check | Stripe webhook delivery log clean; latest backup present; `pnpm test` and `pnpm compliance:check` green on `main` | Dev |

Never change a booking's state, a verified flag or a payout by editing the database directly, except
to reconcile with Stripe after a restore (§4).

## 6. When something breaks

| Symptom | First checks | Usual fix |
|---|---|---|
| Site down or 500s everywhere | Vercel deployment status and function logs; Neon status | Roll back (§2) if it started with a deploy; otherwise check the database variables and Neon |
| Sign-in fails with "Invalid origin" | Site address vs `BETTER_AUTH_URL` and the trusted origins | Correct the variable or the list; redeploy |
| Boat paid but booking still shows "Accepted" | Stripe → Developers → Webhooks: failed deliveries to `/api/stripe/webhook` | Fix the cause (usually the signing secret), then resend the event from Stripe. The webhook is the only thing that marks funds held |
| Payout not released after 48 hours | Has anyone opened the booking? Is the crew member's transfers capability active in Stripe? Is a refund on record? | Open the booking page; finish Stripe onboarding; a refunded booking never pays out |
| A cancellation fails with "The booking changed — refresh" | Two people cancelled the same booking at the same moment with different outcomes | Refresh; the first one won and its refund stands. Nothing was refunded twice |
| Logs show "more was already refunded than … calls for" | An earlier cancellation attempt refunded more than the final outcome's tier | Nothing is taken back automatically. Compare the booking with its refunds in Stripe; the client decides whether to pursue the difference |
| Payment taken twice, or after a cancellation | Stripe payment list for the booking | The webhook refunds orphaned payments automatically; confirm the refund exists in Stripe |
| Credential upload fails | Browser console for a blocked cross-origin request; `S3_*` variables | Add the site address to the bucket's CORS origins (`docs/STORAGE-SWAP.md`) |
| Mobile app cannot reach the API | The API host baked into the build | Keep the old host answering, or ship a new build |
| Build fails with `check-stripe-keys: REFUSED` | The message names the variables at fault (never their values) | Make the secret and publishable keys the same mode; live keys also need `STRIPE_LIVE_MODE=confirmed` and are refused outside production. The previous deployment keeps running meanwhile |
| Webhook deliveries return 400 after a key change | Function logs for "event rejected — the secret key is … mode" | The webhook signing secret belongs to an endpoint in the other mode; set the secret from the matching endpoint |
| Chargeback or failed transfer | Stripe dashboard only — the app does not receive these events today (scope item 4) | Handle in Stripe; the client decides the outcome |

For anything involving money: stop, check Stripe first, and change nothing in the database until the
Stripe record is understood. Response time under the retainer is one business day; there is no
around-the-clock coverage (SOW §7.iii).

## 7. Who to contact

**TO CONFIRM — fill in before sign-off.**

| For | Who | How |
|---|---|---|
| Outage, bug, deploy, anything technical | Developer — Christopher Ament, Ament Home & Tech Services, LLC | |
| Business decisions, policy, dispute outcomes, credential review | Client — Andrew Kennedy, DECKBOOK LLC | |
| Legal wording, classification, insurance, Jones Act, payout characterization | Client's attorney | |
| User-facing support address | | |
| Admin accounts (`ADMIN_EMAILS`) | | |

| Provider | Used for | Account owner | Support |
|---|---|---|---|
| Vercel | hosting | | vercel.com/help |
| Neon | database | | Neon console → Support |
| Cloudflare | document storage | | dash.cloudflare.com → Support |
| Stripe | payments | | support.stripe.com |
| Expo | mobile builds | | expo.dev/support |
| GitHub | source | | support.github.com |
| Apple Developer / Google Play | store listings | | |
| Domain registrar | `deckbook.site` — bought through Vercel 12/16/2026; registration moved to the client's Vercel team `DECKBOOK` 12/19/2026 (client approved the move), Vercel nameservers, renews 12/16/2027 on the client's billing | | vercel.com/help |

**Legal documents.** The four documents live in `apps/web/lib/legal-documents.ts`. To publish or revise
one: paste the client's text into `body` exactly as supplied, set `version` to the client's identifier
for that text (change both together on a revision), run `pnpm test` (it fails on a half-filled entry)
and deploy. From then on the document has a page at `/legal/<key>`, a footer link, and — if marked
`acceptAtSignup` — new accounts must agree to it, recorded per document with that version in the
`legal_acceptance` table. Never edit the wording; never write it. Accounts created before a document
was published have no acceptance on record for it.

**Crew listings.** Crew create and manage their own listing at `/account/listing` (web) and from the
Account tab (mobile). The synthetic sample profiles stay on the board until `DECKBOOK_SEED_LISTINGS=off`
is set on production and the site is redeployed; after that the board shows real listings only.

## 8. Known limits at the time of writing

- Error monitoring and the uptime monitor are live (Sentry, resource `sentry-red-drum`, still on the developer's Vercel account after the 12/19/2026 project transfer; the project keeps the copied connection values). Neither the browser nor the phone app is monitored — server side only. Readable stack traces: the production build writes source maps for the Node server code, uploads them to Sentry and deletes them from the build output (`scripts/source-maps.mjs`, `scripts/upload-source-maps.mjs`; needs `SENTRY_AUTH_TOKEN`, `SENTRY_ORG` and `SENTRY_PROJECT` on production, which the Sentry integration set). This sends the server's source code to Sentry — no user data. Browser files and the edge bundle are not touched, and previews, CI and local builds are built as before. A failed upload never fails a deploy; the build log then says `UPLOAD FAILED` and reports stay unreadable. **TO CONFIRM on the first production deploy that carries it:** the build log says `uploaded`, and the next error report shows source files and lines.
- Rate limiting and the board cache are per server instance and in memory.
- Admin accounts have no second sign-in factor (scope item 4).
- No way for a user to raise a dispute in the app; the 48-hour window simply elapses (Part C, not
  authorized).
- The directory still includes 25 synthetic profiles until they are switched off at cutover.
- A crew member is not notified when an admin takes their listing down; they see it in their account.
- Listings have no photos.
