import Link from "next/link";
import { redirect } from "next/navigation";
import { Container } from "@deckbook/ui";
import { LISTING_AVAILABILITY_DAYS } from "@deckbook/types";
import { claimedProfileId } from "../../../lib/bookings";
import { ownListingView } from "../../../lib/crew-listings";
import { calendarMonths, type ListingFormValues } from "../../../lib/listing-form";
import { listingSessionUser } from "../../../lib/listing-http";
import { todayInFishery } from "../../../lib/rolling-availability";
import { saveOpenDatesAction, setPublishedAction } from "./actions";
import { ListingForm } from "./listing-form";

/* /account/listing — a crew member creates and manages their own listing
   (SOW v2 Addendum 1). Rules live in lib/crew-listings.ts; this page only shows
   state and posts forms. The D-2 disclaimer is the persistent footer here (it is
   placed explicitly on the public profile, sign-up and booking pages). M-2: their rates, free entry. M-3: their calendar —
   nothing here assigns a day. P-4: no score, rank or comparison is shown. */

export const metadata = { title: "Your listing — DECKBOOK" };
export const dynamic = "force-dynamic";

const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"];

const BLANK: ListingFormValues = {
  displayName: "",
  roles: [],
  homePort: "",
  regions: [],
  yearsExperience: "",
  fisheries: [],
  vesselExperience: [],
  dayRateUsd: "",
  halfDayRateUsd: "",
  tournamentRateUsd: "",
  bio: "",
};

const money = (n: number | null) => (n == null ? "" : String(n));

export default async function ListingPage({
  searchParams,
}: {
  searchParams: Promise<{ days?: string }>;
}) {
  const user = await listingSessionUser();
  if (!user) redirect("/sign-in?from=/account/listing");
  const { days } = await searchParams;

  if (user.accountType !== "CREW") {
    return (
      <main className="account">
        <Container wide>
          <div className="account__panel">
            <span className="eyebrow">LISTINGS · CREW ACCOUNTS</span>
            <h1 className="account__status">Listings are the crew side</h1>
            <p className="account__lede">
              You&apos;re signed in with a boat account. Crew list their own services here; boats
              find them on the board and send booking requests.
            </p>
            <Link className="btn btn--brass" href="/directory">See the crew board</Link>
          </div>
        </Container>
      </main>
    );
  }

  const today = todayInFishery();
  const listing = await ownListingView(user.id, today);

  // An account that drives a sample profile (the demo accounts) can't also create a listing.
  if (!listing && (await claimedProfileId(user.id))) {
    return (
      <main className="account">
        <Container wide>
          <div className="account__panel">
            <span className="eyebrow">YOUR LISTING</span>
            <h1 className="account__status">This account drives a sample profile</h1>
            <p className="account__lede">
              Sample profiles can&apos;t be edited. To create a listing of your own, sign up with a
              new crew account.
            </p>
            <Link className="btn btn--ghost-ink" href="/account">Back to your account</Link>
          </div>
        </Container>
      </main>
    );
  }

  const open = new Set(listing?.openDates ?? []);
  const booked = new Set(listing?.bookedDates ?? []);

  return (
    <main className="account listing">
      <Container wide>
        <div className="account__head">
          <div>
            <span className="eyebrow">ACCOUNT · YOUR LISTING</span>
            <h1 className="account__name">{listing ? listing.displayName : "Create your listing"}</h1>
          </div>
          <Link className="btn btn--ghost-ink" href="/account">Back to account</Link>
        </div>

        {listing ? (
          <div className="account__panel listing__status">
            {listing.takenDown ? (
              <>
                <h2 className="account__status">Taken off the board by DECKBOOK</h2>
                <p className="account__lede">
                  An administrator has taken this listing off the board. Your details and your
                  bookings are unchanged.
                </p>
              </>
            ) : listing.published ? (
              <>
                <h2 className="account__status">On the board</h2>
                <p className="account__lede">
                  Boats can find your listing and send you requests. You accept or decline each one.
                </p>
                <div className="listing__status-actions">
                  <a className="btn btn--ghost-ink" href={`/crew/${listing.id}`}>See your public page</a>
                  <form action={setPublishedAction}>
                    <input type="hidden" name="published" value="false" />
                    <button className="btn btn--ghost-ink" type="submit">Take my listing off the board</button>
                  </form>
                </div>
              </>
            ) : (
              <>
                <h2 className="account__status">Not on the board yet</h2>
                <p className="account__lede">
                  Only you can see this listing. Put it on the board when you&apos;re ready; you can
                  take it off again at any time.
                </p>
                <form action={setPublishedAction}>
                  <input type="hidden" name="published" value="true" />
                  <button className="btn btn--brass" type="submit">Put my listing on the board</button>
                </form>
              </>
            )}
          </div>
        ) : (
          <div className="account__panel">
            <p className="account__lede">
              This is what boats see on the crew board. You set your own rates and choose the days
              you&apos;re open. Nothing goes on the board until you put it there.
            </p>
          </div>
        )}

        <div className="account__panel">
          <span className="eyebrow">{listing ? "DETAILS" : "YOUR DETAILS"}</span>
          <ListingForm
            values={
              listing
                ? {
                    displayName: listing.displayName,
                    roles: listing.roles,
                    homePort: listing.homePort,
                    regions: listing.regions,
                    yearsExperience: String(listing.yearsExperience),
                    fisheries: listing.fisheries,
                    vesselExperience: listing.vesselExperience,
                    dayRateUsd: money(listing.dayRateUsd),
                    halfDayRateUsd: money(listing.halfDayRateUsd),
                    tournamentRateUsd: money(listing.tournamentRateUsd),
                    bio: listing.bio,
                  }
                : BLANK
            }
            isNew={!listing}
          />
        </div>

        {listing ? (
          <div className="account__panel" id="days">
            <span className="eyebrow">DAYS YOU&apos;RE OPEN</span>
            <p className="account__lede">
              Mark the days you&apos;re open for a trip, up to {LISTING_AVAILABILITY_DAYS} days ahead.
              Days with an accepted booking show as booked. Any day you leave unmarked shows as closed.
            </p>
            {days === "saved" ? <p className="listing__saved" role="status">Days saved.</p> : null}
            <form action={saveOpenDatesAction} className="listing__calendar">
              {calendarMonths(today, LISTING_AVAILABILITY_DAYS).map((month) => (
                <section key={month.label} className="listing__month" aria-label={month.label}>
                  <h3 className="listing__month-name">{month.label}</h3>
                  <div className="listing__weekdays" aria-hidden="true">
                    {WEEKDAYS.map((w, i) => (
                      <span key={i}>{w}</span>
                    ))}
                  </div>
                  <div className="listing__days">
                    {Array.from({ length: month.leadingBlanks }, (_, i) => (
                      <span key={`blank-${i}`} className="listing__day listing__day--blank" />
                    ))}
                    {month.days.map((d) =>
                      booked.has(d.date) ? (
                        <span key={d.date} className="listing__day listing__day--booked" title="Booked">
                          <span className="listing__day-num">{d.day}</span>
                          <span className="listing__day-tag">booked</span>
                        </span>
                      ) : (
                        <label key={d.date} className="listing__day">
                          <input
                            type="checkbox"
                            name="openDates"
                            value={d.date}
                            defaultChecked={open.has(d.date)}
                            aria-label={`${month.label.split(" ")[0]} ${d.day}`}
                          />
                          <span className="listing__day-num">{d.day}</span>
                        </label>
                      ),
                    )}
                  </div>
                </section>
              ))}
              <div className="listing__calendar-foot">
                <p className="listing__legend">
                  <span className="listing__key listing__key--open" /> open
                  <span className="listing__key listing__key--booked" /> booked
                  <span className="listing__key" /> closed
                </p>
                <button className="btn btn--brass" type="submit">Save my open days</button>
              </div>
            </form>
          </div>
        ) : null}
      </Container>
    </main>
  );
}
