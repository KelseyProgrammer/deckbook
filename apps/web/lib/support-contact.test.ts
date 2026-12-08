import { describe, expect, it } from "vitest";
import { SUPPORT_EMAIL, supportContact } from "./support-contact";

describe("supportContact", () => {
  it("is null while no address has been supplied", () => {
    expect(supportContact(null)).toBeNull();
    expect(supportContact("")).toBeNull();
    expect(supportContact("   ")).toBeNull();
  });

  it("refuses anything that is not one plain email address", () => {
    for (const bad of [
      "not-an-email",
      "a@b",
      "two@example.com, more@example.com",
      "with space@example.com",
      "x@example.com?subject=hi",
      "<x@example.com>",
      'x"@example.com',
    ]) {
      expect(supportContact(bad)).toBeNull();
    }
  });

  it("gives the address and a mailto link for it, trimmed", () => {
    expect(supportContact("  help@example.com ")).toEqual({
      email: "help@example.com",
      mailto: "mailto:help@example.com",
    });
  });

  it("the shipped address is either absent or usable", () => {
    if (SUPPORT_EMAIL !== null) expect(supportContact()).not.toBeNull();
  });
});
