# Status update — DECKBOOK

*Draft for the client · 12/7/2026 · not sent yet (SOW v2 §5.ii)*

---

## Email version

**Subject: DECKBOOK update, and what I need from you**

Hi Andrew,

Short version: the building work I can do on my own is nearly finished. What's left to launch
mostly depends on things only you can provide. The list is below, in the order I'd tackle it.

You can see the current site here:

- The site: https://deckbook-web.vercel.app
- The demo: https://deckbook-demo.vercel.app

Both still show sample crew profiles and use pretend payments. No real money can move yet.

### What's done

- **Crew can list themselves.** A crew member can sign up, build their own profile, set their own
  day rate, and mark the days they're available. You can take a listing down from the admin page if
  you ever need to. This was the missing piece that would have blocked launch, and it's included at
  no extra cost.
- **People can delete their own account.** Both app stores require this.
- **The site is ready for your legal documents.** Once you send them, the site will show them, ask
  each new user to agree at sign-up, and keep a record of who agreed to which version and when.
  Until then, nothing is shown or asked.
- **Refunds are safe.** When a booking is cancelled, the site can refund all or part of the payment
  and can never refund the same booking twice.
- **Real payments have a safety lock.** The site can't take real money until I deliberately switch
  it on, and I won't do that without your go-ahead.
- **App store text is drafted.** The descriptions and answers the App Store and Google Play ask for
  are written and ready for you to read. I'm sending that draft along with this note.
- **The iPhone app is ready for its first store build.** I can start as soon as the Apple account
  exists.
- **Launch checklist and operating guide are drafted.** The checklist is what we both sign before
  the first real user. The guide explains how the site is run, backed up, and who to call.
- **Security checks came back clean.** Two automated scans of the code found nothing to fix.

The crew listing and account deletion screens are live on the website now. They're also built into
the phone app and will show up there with the next app version.

### What I need from you

**To get into the app stores**

1. **An Apple Developer account in the company's name.** Apple asks for a D-U-N-S number (a business
   ID number) before it will open one. That step can take a while, so it's the one to start first.
   Once the account is open, add me as an admin.
2. **A Google Play Console account in the company's name.** Same idea for Android. Add me as an
   admin.
3. **A privacy policy on a public web page.** Both stores require a link to it. I just need the
   link.
4. **A support email address.** This is where users write for help. It gets shown in the stores and
   in the app.
5. **Your read of the app store text.** Tell me what to change, or reply "looks good."

**To take real payments**

6. **Four documents, in their final wording:** Terms of Service, Privacy Policy, booking agreement,
   and cancellation policy. Our agreement calls for these to be approved by your attorney. I can't
   write them, but I'll put them on the site as soon as I have them.
7. **Your refund rules.** How much does the boat get back in each of these three cases?
   - the trip is cancelled for weather
   - the boat cancels
   - the crew member cancels

   If any answer is less than a full refund, also tell me who keeps the rest.
8. **Your platform fee.** The percentage DECKBOOK charges on each booking.
9. **A Stripe account in the company's name, set up for real payments.** Stripe is the service that
   handles the money. I'll walk you through connecting it.
10. **A short written go-ahead to turn real payments on.** Our agreement asks for this in writing.
    One line by email or text is enough.
11. **The email addresses of the people who should have admin access.**

**To hand everything over to you (this can wait until last)**

12. **Company-owned accounts for the pieces that run the site:** website hosting, the database, the
    app build service, the code, and a web address (domain name). I'll send exact sign-up steps for
    each when we get there. Then I'll move everything into your name.

### Choices I made for you — please confirm

To keep things moving I picked sensible defaults. Reply "OK" or tell me what to change.

*Crew listings*

- A new listing appears on the board as soon as the crew member publishes it. There's no approval
  step. You can take a listing down afterwards.
- Home ports and regions are picked from a fixed list of South Florida locations, not typed in.
- A listing needs a name, at least one role, a home port, and a day rate. Everything else is
  optional.
- Crew don't agree to any extra listing rules beyond what everyone agrees to at sign-up.

*Deleting an account*

- Uploaded credential documents are deleted right away.
- If Stripe can't close the crew member's payout account at that moment, the deletion still goes
  through and I follow up by hand.
- Past booking records are kept as financial records, with the person's details removed. Your
  privacy policy should say so.

*Agreeing to your documents*

- New users agree to all four documents when they sign up.
- The record of what someone agreed to is kept even if they later delete their account.

### Four things outside our agreement

None of these are in our signed agreement, so I won't start any of them unless you ask. I'd
recommend the first three before real money moves.

1. **Automatic payouts.** Today a crew payout goes out when someone opens the booking after the trip,
   not on a timer. If nobody opens it, the payout waits.
2. **Chargebacks and failed payouts.** The site doesn't yet react when a card payment is disputed or
   a payout fails.
3. **Two-step sign-in for admins.** Admin accounts sign in with a password only.
4. **Dashboard counts.** Two numbers on the admin dashboard read low. That matters because the
   monthly retainer in our agreement starts based on the completed-bookings number.

One note for the record: the rename from Crew Market to DECKBOOK is done. I'll write it up as a
scope change note, as our agreement asks.

### What happens next

As each item above arrives, I can do the matching piece of work right away. The Apple account is
the slowest part, so starting it first will save the most time.

Thanks,
Chris

---

## Text message version

*Written by Chris, revised 12/7/2026. This is the message being sent. Where it differs from the
longer email version above, this one is current.*

Hi Andrew, it's Chris with a DECKBOOK update.

Where things stand: the building I can do on my own is nearly done. Crew can now sign up and list themselves, people can delete their own accounts, refunds are set up, and the site is ready for your legal documents. Real payments stay locked until you give me the go-ahead, so no real money can move yet.

What I need from you, in order:
1. An Apple Developer account in the company's name. Please start this first. Apple needs a D-U-N-S number (a business ID), and that's the slowest step. Add me as an admin.
2. A Google Play Console account in the company's name. Add me as an admin.
3. Four legal documents: Terms of Service, Privacy Policy, booking agreement and cancellation policy. Our agreement calls for these to be approved by your attorney. The app stores also need the Privacy Policy posted on a public web page before they'll accept the app. If you'd like, I can draft all four for an added fee and get them to an attorney for approval. Just let me know and I'll send you a quote.
4. Your refund rules: how much the boat gets back if the trip is cancelled for weather, if the boat cancels, and if the crew member cancels. If it's less than a full refund, who keeps the rest?
5. Your platform fee (the % DECKBOOK takes per booking).
6. A Stripe account in the company's name for real payments. I'll walk you through it.
7. Emails for anyone who should have admin access.

Later: company-owned accounts for hosting, the database, app builds, the code and a domain, so I can move everything into your name.

For user support, I'll list Amenthomeandtechservices@gmail.com in the app stores and the app for now.

Also good to know:
- I picked some default settings to keep things moving. For example, crew listings go live without an approval step, and you can take them down after. Reply OK or tell me what you'd like changed.
- Four things aren't in our agreement, so I won't start them unless you ask: automatic crew payouts, handling chargebacks and failed payouts, two-step sign-in for admins, and fixing two admin dashboard numbers that read low. That last one matters because the retainer start is based on completed bookings. I'd recommend the first three before real money moves.

Thanks!
