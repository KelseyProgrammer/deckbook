// Authed calls for the crew member's own listing (SOW v2 Addendum 1). Thin: every
// rule is the server's (apps/web/lib/crew-listings.ts). Absolute URLs on purpose —
// authClient prepends its /api/auth base to relative paths (see account.tsx).
import { authClient } from "./auth-client";
import { API_URL } from "./api";
import type { OwnerListing } from "./listing";

type Result = { listing: OwnerListing | null; error: unknown; status: number | null };

async function call(path: string, method: "GET" | "POST" | "PATCH" | "PUT", body?: unknown): Promise<Result> {
  const { data, error } = await authClient.$fetch<{ listing: OwnerListing }>(`${API_URL}${path}`, {
    method,
    ...(body !== undefined ? { body } : {}),
  });
  if (error || !data) {
    return { listing: null, error: error ?? {}, status: (error as { status?: number } | null)?.status ?? null };
  }
  return { listing: data.listing, error: null, status: 200 };
}

/** The caller's listing; `status` 404 means they have none yet. */
export const fetchOwnListing = () => call("/api/listing", "GET");
export const createOwnListing = (input: unknown) => call("/api/listing", "POST", input);
export const updateOwnListing = (input: unknown) => call("/api/listing", "PATCH", input);
export const setOwnListingPublished = (published: boolean) => call("/api/listing/publish", "POST", { published });
export const saveOwnOpenDates = (openDates: string[]) => call("/api/listing/availability", "PUT", { openDates });
