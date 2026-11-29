import { stripeKeyMode } from "@deckbook/payments";
import seed from "../data/seed-crew.json";

/* What the public site must still say about itself before launch — derived from
   the real state, never hand-written copy, so it disappears on its own at cutover
   (SOW v2 B1/B3): the listings note goes when the synthetic registry is switched off,
   the payments note when the publishable key is a live key. Server components
   only (the payments package is server-side). */

/** True while the synthetic seed registry is on the board (G-1). Same switch as
    crew-registry.ts: DECKBOOK_SEED_LISTINGS=off at cutover turns both off. Real,
    crew-created listings can share the board with it before then, so the wording
    says the board INCLUDES synthetic listings, never that all of them are. */
export const listingsSynthetic =
  (seed as { synthetic?: boolean }).synthetic === true && process.env.DECKBOOK_SEED_LISTINGS !== "off";

export function launchNotes(state: { synthetic: boolean; publishableKey: string | undefined }): string[] {
  const notes: string[] = [];
  if (state.synthetic) notes.push("BOARD INCLUDES SYNTHETIC LISTINGS");
  if (stripeKeyMode(state.publishableKey) !== "live") notes.push("PAYMENTS IN TEST MODE");
  return notes;
}

/** The notes for this deployment, in display order. Empty at launch. */
export function currentLaunchNotes(): string[] {
  return launchNotes({
    synthetic: listingsSynthetic,
    publishableKey: process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY,
  });
}
