import {
  calendarMonths,
  listingInputFromText,
  type CalendarMonth,
  type ListingTextValues,
} from "@deckbook/types";

/* Web-form adapter for the listing page (SOW v2 Addendum 1). The parsing and the
   calendar layout live in packages/types (shared with the mobile screen); this file
   only reads a FormData into those shapes. No rules here. */

export { calendarMonths };
export type { CalendarMonth };
/** What the form's inputs hold — strings for the typed numbers, so a rejected save
    can show the form again exactly as the person left it. */
export type ListingFormValues = ListingTextValues;

const list = (fd: FormData, key: string) => fd.getAll(key).map(String);
const text = (fd: FormData, key: string) => String(fd.get(key) ?? "");

/** The submitted form, untouched — fed back as the form's defaults after a save. */
export function rawListingFormValues(fd: FormData): ListingFormValues {
  return {
    displayName: text(fd, "displayName"),
    roles: list(fd, "roles"),
    homePort: text(fd, "homePort"),
    regions: list(fd, "regions"),
    yearsExperience: text(fd, "yearsExperience"),
    fisheries: list(fd, "fisheries"),
    vesselExperience: list(fd, "vesselExperience"),
    dayRateUsd: text(fd, "dayRateUsd"),
    halfDayRateUsd: text(fd, "halfDayRateUsd"),
    tournamentRateUsd: text(fd, "tournamentRateUsd"),
    bio: text(fd, "bio"),
  };
}

/** A submitted form as the shared validation's input. */
export function listingInputFromForm(fd: FormData) {
  return listingInputFromText(rawListingFormValues(fd));
}
