"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createListing, ownListing, setOpenDates, setPublished, updateListing } from "../../../lib/crew-listings";
import { listingInputFromForm, rawListingFormValues, type ListingFormValues } from "../../../lib/listing-form";
import { listingSessionUser } from "../../../lib/listing-http";
import { todayInFishery } from "../../../lib/rolling-availability";

/* Thin web-form wrappers around lib/crew-listings.ts — the ONE home for the listing
   rules (pattern: account/credential-actions.ts). This file adds only web concerns:
   the session redirect, form parsing and cache revalidation. Never add a rule here. */

export type ListingFormState = {
  saved?: boolean;
  error?: string;
  fields?: Record<string, string>;
  /** The form as submitted. React resets a form to its defaults after an action
      runs, so the defaults must be what the person typed or a rejected save would
      wipe their work. */
  values?: ListingFormValues;
};

async function requireUser() {
  const user = await listingSessionUser();
  if (!user) redirect("/sign-in?from=/account/listing");
  return user;
}

function revalidateListingSurfaces(listingId: string) {
  revalidatePath("/account/listing");
  revalidatePath("/account");
  revalidatePath("/directory");
  revalidatePath(`/crew/${listingId}`);
}

/** Create the listing on first save, edit it afterwards. */
export async function saveListing(_prev: ListingFormState, formData: FormData): Promise<ListingFormState> {
  const user = await requireUser();
  const input = listingInputFromForm(formData);
  const existing = await ownListing(user.id);
  const result = existing ? await updateListing(user, input) : await createListing(user, input);
  const values = rawListingFormValues(formData);
  if ("error" in result) return { error: result.error, fields: result.fields, values };
  revalidateListingSurfaces(result.listing.id);
  return { saved: true, values };
}

export async function setPublishedAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const result = await setPublished(user, formData.get("published") === "true");
  if (!("error" in result)) revalidateListingSurfaces(result.listing.id);
}

export async function saveOpenDatesAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const result = await setOpenDates(user, formData.getAll("openDates").map(String), todayInFishery());
  if (!("error" in result)) revalidateListingSurfaces(result.listing.id);
  redirect("/account/listing?days=saved#days");
}
