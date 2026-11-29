import { createListing, updateListing } from "../../../lib/crew-listings";
import {
  badRequest,
  jsonBody,
  listingResponse,
  listingSessionUser,
  ownListingResponse,
  signInRequired,
} from "../../../lib/listing-http";

/* /api/listing — the signed-in crew member's OWN listing (SOW v2 Addendum 1).
   GET reads it, POST creates it (one per account), PATCH edits its fields. The
   owner is always the session user; nothing in a body can name another account.
   Rules: lib/crew-listings.ts. */

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await listingSessionUser();
  if (!user) return signInRequired();
  return ownListingResponse(user);
}

export async function POST(req: Request) {
  const user = await listingSessionUser();
  if (!user) return signInRequired();
  const body = await jsonBody(req);
  if (!body) return badRequest();
  return listingResponse(user, await createListing(user, body), 201);
}

export async function PATCH(req: Request) {
  const user = await listingSessionUser();
  if (!user) return signInRequired();
  const body = await jsonBody(req);
  if (!body) return badRequest();
  return listingResponse(user, await updateListing(user, body));
}
