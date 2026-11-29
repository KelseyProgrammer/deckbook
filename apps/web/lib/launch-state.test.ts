import { describe, expect, it } from "vitest";
import { launchNotes } from "./launch-state";

describe("launchNotes", () => {
  it("says both things while listings are synthetic and payments are in test mode", () => {
    expect(launchNotes({ synthetic: true, publishableKey: "pk_test_x" })).toEqual([
      "BOARD INCLUDES SYNTHETIC LISTINGS",
      "PAYMENTS IN TEST MODE",
    ]);
  });
  it("treats a missing or unreadable key as not live", () => {
    expect(launchNotes({ synthetic: false, publishableKey: undefined })).toEqual(["PAYMENTS IN TEST MODE"]);
    expect(launchNotes({ synthetic: false, publishableKey: "nope" })).toEqual(["PAYMENTS IN TEST MODE"]);
  });
  it("drops the payments note once the publishable key is live", () => {
    expect(launchNotes({ synthetic: true, publishableKey: "pk_live_x" })).toEqual(["BOARD INCLUDES SYNTHETIC LISTINGS"]);
  });
  it("says nothing at launch: real listings and live payments", () => {
    expect(launchNotes({ synthetic: false, publishableKey: "pk_live_x" })).toEqual([]);
  });
});
