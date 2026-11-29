import { claimedProfileId } from "../../lib/bookings";
import { isPublicListing, ownListing } from "../../lib/crew-listings";

/* Account-page entry to the crew member's own listing (SOW v2 Addendum 1). States a
   fact about the listing and links to /account/listing — nothing is edited here.
   An account that drives a sample profile (the demo accounts) gets no panel. */
export async function ListingSection({ userId }: { userId: string }) {
  const listing = await ownListing(userId);
  if (!listing && (await claimedProfileId(userId))) return null;

  const state = !listing
    ? {
        heading: "You don't have a listing yet",
        lede:
          "Create your listing to appear on the crew board. You set your own rates and choose the " +
          "days you're open; nothing goes on the board until you put it there.",
        action: "Create your listing",
        primary: true,
      }
    : listing.unlistedByAdminAt
      ? {
          heading: "Your listing has been taken off the board",
          lede: "An administrator has taken it off the board. Your details and bookings are unchanged.",
          action: "Open your listing",
          primary: false,
        }
      : isPublicListing(listing)
        ? {
            heading: "Your listing is on the board",
            lede: "Boats can find you and send requests. Edit your details, rates and open days at any time.",
            action: "Edit your listing",
            primary: false,
          }
        : {
            heading: "Your listing isn't on the board yet",
            lede: "It's saved and only you can see it. Put it on the board when you're ready.",
            action: "Open your listing",
            primary: true,
          };

  return (
    <div className="account__panel">
      <span className="eyebrow">YOUR LISTING</span>
      <h2 className="account__status">{state.heading}</h2>
      <p className="account__lede">{state.lede}</p>
      <a className={`btn ${state.primary ? "btn--brass" : "btn--ghost-ink"}`} href="/account/listing">
        {state.action}
      </a>
    </div>
  );
}
