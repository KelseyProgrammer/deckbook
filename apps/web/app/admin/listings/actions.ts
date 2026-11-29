"use server";

import { revalidatePath } from "next/cache";
import { sessionUser } from "../../../lib/bookings";
import { isAdminEmail } from "../../../lib/credential-rules";
import { adminSetTakedown } from "../../../lib/crew-listings";

/* Admin take-down / restore of a crew listing (SOW v2 Addendum 1). The allowlist is
   re-checked in the action, not just the page (same posture as
   admin/credentials/actions.ts). The rule itself lives in lib/crew-listings.ts. */

export async function setListingTakedown(formData: FormData): Promise<void> {
  const user = await sessionUser();
  if (!user || !isAdminEmail(user.email, process.env.ADMIN_EMAILS)) return;

  const listingId = String(formData.get("listingId") ?? "");
  const result = await adminSetTakedown(listingId, formData.get("takenDown") === "1");
  revalidatePath("/admin/listings");
  if ("error" in result) return;
  revalidatePath("/directory");
  revalidatePath(`/crew/${listingId}`);
  revalidatePath("/account/listing");
  revalidatePath("/account");
}
