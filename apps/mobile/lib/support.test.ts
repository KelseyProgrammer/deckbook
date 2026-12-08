import { describe, expect, it } from "vitest";
import { supportFromResponse } from "./support";

describe("supportFromResponse", () => {
  it("reads the address the server publishes", () => {
    expect(supportFromResponse({ email: "help@example.com" })).toEqual({
      email: "help@example.com",
      mailto: "mailto:help@example.com",
    });
  });

  it("is null when the server has no address", () => {
    expect(supportFromResponse({ email: null })).toBeNull();
    expect(supportFromResponse({})).toBeNull();
  });

  it("is null for anything unexpected — the row then stays hidden", () => {
    for (const bad of [null, undefined, "help@example.com", 7, [], { email: 7 }, { email: "nope" }, { email: "a@b.c?x=1" }]) {
      expect(supportFromResponse(bad)).toBeNull();
    }
  });
});
