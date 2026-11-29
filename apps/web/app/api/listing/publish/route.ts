import { setPublished } from "../../../../lib/crew-listings";
import { badRequest, jsonBody, listingResponse, listingSessionUser, signInRequired } from "../../../../lib/listing-http";

/* POST /api/listing/publish — the crew member's own switch for whether their listing
   is on the board. `{ published: boolean }`. It cannot clear an admin take-down. */

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const user = await listingSessionUser();
  if (!user) return signInRequired();
  const body = await jsonBody(req);
  if (!body || typeof body.published !== "boolean") return badRequest("published must be true or false");
  return listingResponse(user, await setPublished(user, body.published));
}
