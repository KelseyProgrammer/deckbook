# Weekly status update — DECKBOOK

*Draft for the client · week of 11/23/2026 · not sent yet (SOW v2 §5.ii)*

---

## Email version

**Subject: DECKBOOK weekly update, week of 11/23**

Hi Andrew,

Here's where things stand this week.

**Done this week**

- **Account deletion (A1).** People can now delete their own account. It's live on the website and
  built into the phone app, where it will reach users with the next app build. I tested it start to
  finish in test mode for both a boat account and a crew account.
- **Go-live checklist and runbook (B5).** Both are drafted. The checklist is the list we both sign
  before the first real user; the runbook covers how the site is deployed, backed up, and who to
  call. I'll send them when you're ready to read through.
- **Live-payments safeguard (B1).** The site now refuses to run with real Stripe keys unless they're
  set up correctly and I've deliberately switched live mode on. That switch stays off until I have
  your written go-ahead.
- **Site wording.** I removed the outdated "pre-launch build" text. The site still says the listings
  are sample profiles and that payments are in test mode, because both are true today. Those labels
  remove themselves at launch.
- **iPhone app setup (A2).** The app's settings are ready for its first App Store build, so I can
  start as soon as the Apple account exists.
- **Security check.** I ran two automated security scans across the code. Neither found anything
  that needs fixing.
- **Housekeeping.** The sample crew board now always shows current dates, and site updates no longer
  depend on an outside font service that failed twice this week.

**Waiting on you**

For the app stores (Part A):

1. An Apple Developer account in the company's name (Apple requires a D-U-N-S number) and a Google
   Play Console account, with admin access for me.
2. A public privacy policy link and a support contact (an email address or a web page).
3. Your written OK on how account deletion handles three things. I built these as defaults and can
   change them:
   - Uploaded credential documents are deleted immediately.
   - If Stripe can't close the crew member's payout account at that moment, the deletion still goes
     through and I follow up by hand.
   - Booking records are kept as financial records with the person's details removed. Your privacy
     policy should say so, which is one for your attorney.

For going live (Part B):

4. Written confirmation that you've had legal advice on the delayed-payout setup and choose to go
   live. I can't turn on real payments before this.
5. Your attorney-approved Terms of Service, Privacy Policy, booking agreement and cancellation
   policy.
6. Your decisions on cancellation refund amounts and the final platform fee.
7. The email addresses that should have admin access, and a support email address.
8. Owner accounts in the company's name for hosting, database, file storage, the app build service,
   the code repository and a domain, so I can transfer everything to you.

**Five decisions outside the current scope**

None of these are in the signed SOW, so I won't start any of them without your say-so.

1. **Real crew listings.** This one blocks launch. Today the directory is 25 sample profiles, and a
   crew member can only take over one of those. Once the samples are removed there's no way for a
   real person to list themselves. I'll send a short addendum that adds this to our agreement at
   no extra cost; it just needs your signature before I start.
2. **Automatic payout release.** Right now a payout goes out when someone opens the booking after
   the 48-hour window, not on a timer. It's a small fix that I'd recommend doing with the
   live-payments work.
3. **The rename to DECKBOOK.** It's done; I just need to record it as a scope change note.
4. **Chargebacks, failed payouts and admin sign-in.** The site doesn't yet react to chargebacks or
   failed payouts, and admin accounts don't have two-step sign-in. I'd recommend both before real
   money moves.
5. **Admin dashboard counts.** Two figures on the dashboard under-count. That matters because the
   monthly retainer starts based on the dashboard's completed-bookings number.

Nothing is blocked on my side this week. Everything left needs one of the items above.

Thanks,
Chris

---

## Short text version

> DECKBOOK update: account deletion is live on the site and built into the app. Go-live checklist
> and runbook are drafted, the iPhone app is ready for its first build, and two security scans came
> back clean. Everything left is waiting on you: Apple + Google developer accounts, privacy policy
> link + support contact, the attorney-approved legal docs, your written go-ahead for live payments,
> refund amounts + fee, admin emails, and company-owned accounts for the transfer. Biggest open
> question: there's no way yet for real crew to list themselves, which blocks launch. I'll send a
> short addendum to add that at no extra cost. Full details by email.
