import { setOpenDates } from "../../../../lib/crew-listings";
import { badRequest, jsonBody, listingResponse, listingSessionUser, signInRequired } from "../../../../lib/listing-http";
import { todayInFishery } from "../../../../lib/rolling-availability";

/* PUT /api/listing/availability — replaces the days the crew member has marked
   open: `{ openDates: ["YYYY-MM-DD", ...] }`. Their own calendar (M-3); days outside
   the window or in the past are dropped, never an error. */

export const dynamic = "force-dynamic";

export async function PUT(req: Request) {
  const user = await listingSessionUser();
  if (!user) return signInRequired();
  const body = await jsonBody(req);
  if (!body || !Array.isArray(body.openDates)) return badRequest("openDates must be a list of dates");
  return listingResponse(user, await setOpenDates(user, body.openDates, todayInFishery()));
}
