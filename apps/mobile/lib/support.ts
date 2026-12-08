import { supportContactFor, type SupportContact } from "@deckbook/types";

/* Support contact for the Account tab (SOW v2 A4). The address lives on the server
   (GET /api/support) so it can change without a new app build. Anything other than
   one plain address reads as "none", and the support row stays hidden. */

export type { SupportContact };

export function supportFromResponse(json: unknown): SupportContact | null {
  if (typeof json !== "object" || json === null || Array.isArray(json)) return null;
  return supportContactFor((json as { email?: unknown }).email);
}
