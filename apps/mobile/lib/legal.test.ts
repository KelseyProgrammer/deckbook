import { describe, expect, it } from "vitest";
import { signupLegalDocs, signupReady, type LegalState } from "./legal";

describe("signupLegalDocs — which documents the sign-up screen must ask about", () => {
  it("is empty when the server lists nothing", () => {
    expect(signupLegalDocs({ documents: [], signupRequired: [] })).toEqual([]);
  });
  it("keeps only required documents, in the server's order, with a full URL", () => {
    const docs = signupLegalDocs(
      {
        documents: [
          { key: "terms", title: "Terms of Service", version: "v1", path: "/legal/terms" },
          { key: "cancellation-policy", title: "Cancellation Policy", version: "v4", path: "/legal/cancellation-policy" },
          { key: "privacy", title: "Privacy Policy", version: "v2", path: "/legal/privacy" },
        ],
        signupRequired: ["terms", "privacy"],
      },
      "https://example.test",
    );
    expect(docs).toEqual([
      { key: "terms", title: "Terms of Service", url: "https://example.test/legal/terms" },
      { key: "privacy", title: "Privacy Policy", url: "https://example.test/legal/privacy" },
    ]);
  });
  it("tolerates a malformed response as 'nothing known'", () => {
    expect(signupLegalDocs(null)).toEqual([]);
    expect(signupLegalDocs({ documents: "x", signupRequired: 3 })).toEqual([]);
  });
});

describe("signupReady — can the form be submitted?", () => {
  const ready = (docs: number): LegalState => ({
    kind: "ready",
    docs: Array.from({ length: docs }, (_, i) => ({ key: `k${i}`, title: `T${i}`, url: "u" })),
  });
  it("not while the document list is loading or failed to load", () => {
    expect(signupReady({ kind: "loading" }, false)).toBe(false);
    expect(signupReady({ kind: "error" }, true)).toBe(false);
  });
  it("yes with nothing to accept; otherwise only once the box is ticked", () => {
    expect(signupReady(ready(0), false)).toBe(true);
    expect(signupReady(ready(2), false)).toBe(false);
    expect(signupReady(ready(2), true)).toBe(true);
  });
});
