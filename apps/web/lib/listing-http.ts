import { headers } from "next/headers";
import { auth } from "./auth";
import { claimedProfileId } from "./bookings";
import { ownListingView, type ListingResult, type ListingUser } from "./crew-listings";
import { todayInFishery } from "./rolling-availability";

/* Shared plumbing for the /api/listing routes (SOW v2 Addendum 1): session gate,
   body parse, and one way to answer. No rules here — those live in
   lib/crew-listings.ts. Responses are never cached: they are the caller's own data. */

const NO_STORE = { "Cache-Control": "no-store" };

export async function listingSessionUser(): Promise<ListingUser | null> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) return null;
  const u = session.user as { id: string; accountType?: string };
  return { id: u.id, accountType: u.accountType };
}

export const signInRequired = () => new Response("sign in required", { status: 401 });

export const badRequest = (error = "bad request") => Response.json({ error }, { status: 400, headers: NO_STORE });

/** The request body as a plain object, or null when it is not JSON. */
export async function jsonBody(req: Request): Promise<Record<string, unknown> | null> {
  try {
    const body = await req.json();
    return body && typeof body === "object" && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** Answer a service result: the error as given, or the caller's fresh owner view. */
export async function listingResponse(user: ListingUser, result: ListingResult, okStatus = 200): Promise<Response> {
  if ("error" in result) {
    return Response.json(
      { error: result.error, ...(result.fields ? { fields: result.fields } : {}) },
      { status: result.status, headers: NO_STORE },
    );
  }
  const listing = await ownListingView(user.id, todayInFishery());
  return Response.json({ listing }, { status: okStatus, headers: NO_STORE });
}

export async function ownListingResponse(user: ListingUser): Promise<Response> {
  const listing = await ownListingView(user.id, todayInFishery());
  if (!listing) {
    // An account that drives a sample profile (the demo accounts) can never create a
    // listing. Still a 404, so older app builds behave as before; `reason` lets the
    // app explain instead of offering a form whose save would be refused.
    const body = (await claimedProfileId(user.id))
      ? { error: "This account drives a sample profile.", reason: "SAMPLE_PROFILE" }
      : { error: "You don't have a listing yet." };
    return Response.json(body, { status: 404, headers: NO_STORE });
  }
  return Response.json({ listing }, { headers: NO_STORE });
}
