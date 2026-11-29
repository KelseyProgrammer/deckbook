import { beforeEach, describe, expect, it, vi } from "vitest";
import type { LegalDocument } from "./legal-documents";

const seams = vi.hoisted(() => ({ prisma: { legalAcceptance: { createMany: vi.fn() } } }));
vi.mock("server-only", () => ({}));
vi.mock("@deckbook/db", () => ({ prisma: seams.prisma }));

import { recordSignupAcceptance } from "./legal-acceptance";

const TERMS: LegalDocument = { key: "terms", title: "Terms of Service", version: "v1", body: "Text.", acceptAtSignup: true };
const PRIVACY: LegalDocument = { key: "privacy", title: "Privacy Policy", version: "2027-01-15", body: "Text.", acceptAtSignup: true };
const UNSUPPLIED: LegalDocument = { key: "cancellation-policy", title: "Cancellation Policy", version: null, body: null, acceptAtSignup: true };
const NOT_AT_SIGNUP: LegalDocument = { key: "booking-agreement", title: "Booking Agreement", version: "v2", body: "Text.", acceptAtSignup: false };

beforeEach(() => {
  vi.clearAllMocks();
  seams.prisma.legalAcceptance.createMany.mockResolvedValue({ count: 2 });
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("recordSignupAcceptance", () => {
  it("writes one row per document the new account had to agree to, with its exact version", async () => {
    const at = new Date("2027-02-01T12:00:00Z");
    const n = await recordSignupAcceptance("u-1", [TERMS, PRIVACY, UNSUPPLIED, NOT_AT_SIGNUP], at);
    expect(n).toBe(2);
    expect(seams.prisma.legalAcceptance.createMany).toHaveBeenCalledWith({
      data: [
        { userId: "u-1", documentKey: "terms", version: "v1", context: "SIGNUP", acceptedAt: at },
        { userId: "u-1", documentKey: "privacy", version: "2027-01-15", context: "SIGNUP", acceptedAt: at },
      ],
    });
  });

  it("writes nothing while no document has been supplied", async () => {
    expect(await recordSignupAcceptance("u-1", [UNSUPPLIED], new Date())).toBe(0);
    expect(seams.prisma.legalAcceptance.createMany).not.toHaveBeenCalled();
  });

  it("never throws: a failed write is logged without personal data and sign-up carries on", async () => {
    seams.prisma.legalAcceptance.createMany.mockRejectedValue(new Error("db down for crew@example.test"));
    expect(await recordSignupAcceptance("u-1", [TERMS], new Date())).toBe(0);
    const logged = (console.error as unknown as { mock: { calls: unknown[][] } }).mock.calls.flat().join(" ");
    expect(logged).toContain("u-1");
    expect(logged).not.toContain("example.test");
  });
});
