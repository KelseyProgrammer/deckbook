/* Support contact (SOW v2 A4). This file is the ONE place the support address is set.
   Both app stores require a way for users to reach support, shown in the app.

   The address below was supplied by the developer on 12/7/2026 as the contact
   "for now"; replace it with the client's own support address when they provide one.
   Set it to null to hide the support link everywhere: the website footer, the
   /api/support answer and the phone app's Account tab all read from here.

   Pure module (no server imports). */

import { supportContactFor, type SupportContact } from "@deckbook/types";

export const SUPPORT_EMAIL: string | null = "Amenthomeandtechservices@gmail.com";

/** The address and its mailto link, or null when none is set or it is not one plain address. */
export function supportContact(email: string | null = SUPPORT_EMAIL): SupportContact | null {
  return supportContactFor(email);
}
