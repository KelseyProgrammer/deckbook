import { describe, expect, it } from "vitest";
import {
  LEGAL_DOCUMENTS,
  acceptanceRows,
  isPublished,
  legalBlocks,
  publishedDocuments,
  registryProblems,
  signupAcceptanceError,
  signupDocuments,
  type LegalDocument,
} from "./legal-documents";

const doc = (over: Partial<LegalDocument> = {}): LegalDocument => ({
  key: "terms",
  title: "Terms of Service",
  version: "2027-01-15",
  body: "First paragraph.\n\nSecond paragraph.",
  acceptAtSignup: true,
  ...over,
});

describe("the shipped registry", () => {
  it("names the four SOW documents and is internally consistent", () => {
    expect(LEGAL_DOCUMENTS.map((d) => d.key)).toEqual(["terms", "privacy", "booking-agreement", "cancellation-policy"]);
    expect(registryProblems(LEGAL_DOCUMENTS)).toEqual([]);
  });
});

describe("isPublished", () => {
  it("needs both a version and text", () => {
    expect(isPublished(doc())).toBe(true);
    expect(isPublished(doc({ version: null }))).toBe(false);
    expect(isPublished(doc({ body: null }))).toBe(false);
    expect(isPublished(doc({ body: "   \n " }))).toBe(false);
  });
});

describe("publishedDocuments / signupDocuments", () => {
  const registry = [
    doc(),
    doc({ key: "privacy", title: "Privacy Policy", version: null, body: null }),
    doc({ key: "cancellation-policy", title: "Cancellation Policy", acceptAtSignup: false }),
  ];
  it("lists only documents that have been supplied", () => {
    expect(publishedDocuments(registry).map((d) => d.key)).toEqual(["terms", "cancellation-policy"]);
  });
  it("sign-up asks only for published documents marked for sign-up", () => {
    expect(signupDocuments(registry).map((d) => d.key)).toEqual(["terms"]);
  });
  it("asks for nothing while no document has been supplied", () => {
    expect(signupDocuments([doc({ version: null, body: null })])).toEqual([]);
  });
});

describe("signupAcceptanceError — the sign-up gate", () => {
  it("lets sign-up through untouched while there is nothing to accept", () => {
    expect(signupAcceptanceError(undefined, [])).toBeNull();
    expect(signupAcceptanceError(false, [])).toBeNull();
  });
  it("refuses sign-up without acceptance once documents are published, naming them", () => {
    const docs = [doc(), doc({ key: "privacy", title: "Privacy Policy" })];
    expect(signupAcceptanceError(undefined, docs)).toBe(
      "You must agree to the Terms of Service and Privacy Policy to create an account.",
    );
    expect(signupAcceptanceError(false, docs)).not.toBeNull();
    expect(signupAcceptanceError("true", docs)).not.toBeNull(); // a real boolean only
    expect(signupAcceptanceError(true, docs)).toBeNull();
  });
  it("names one, two or several documents readably", () => {
    expect(signupAcceptanceError(false, [doc()])).toMatch(/agree to the Terms of Service to create/);
    expect(
      signupAcceptanceError(false, [
        doc(),
        doc({ key: "privacy", title: "Privacy Policy" }),
        doc({ key: "cancellation-policy", title: "Cancellation Policy" }),
      ]),
    ).toMatch(/Terms of Service, Privacy Policy and Cancellation Policy/);
  });
});

describe("acceptanceRows — what gets recorded", () => {
  it("one row per accepted document with its exact version and one shared timestamp", () => {
    const at = new Date("2027-02-01T12:00:00Z");
    const rows = acceptanceRows("u-1", [doc(), doc({ key: "privacy", title: "Privacy Policy", version: "v3" })], at);
    expect(rows).toEqual([
      { userId: "u-1", documentKey: "terms", version: "2027-01-15", context: "SIGNUP", acceptedAt: at },
      { userId: "u-1", documentKey: "privacy", version: "v3", context: "SIGNUP", acceptedAt: at },
    ]);
  });
  it("records nothing when there was nothing to accept", () => {
    expect(acceptanceRows("u-1", [], new Date())).toEqual([]);
  });
});

describe("registryProblems — guards against a half-supplied document", () => {
  it("flags text without a version, a version without text, and duplicate keys", () => {
    const problems = registryProblems([
      doc({ version: null }),
      doc({ key: "privacy", title: "Privacy Policy", body: null }),
      doc({ key: "privacy", title: "Privacy Policy" }),
    ]);
    expect(problems).toHaveLength(3);
    expect(problems.join(" ")).toMatch(/terms.*version/);
    expect(problems.join(" ")).toMatch(/privacy.*text/);
    expect(problems.join(" ")).toMatch(/duplicate/i);
  });
});

describe("legalBlocks — shows the supplied text without changing a word", () => {
  it("splits headings and paragraphs and keeps every character of the wording", () => {
    const blocks = legalBlocks("# 1. Scope\n\nFirst para,\nsecond line.\n\n\n## 1.1 Detail\nBody.");
    expect(blocks).toEqual([
      { kind: "heading", level: 1, text: "1. Scope" },
      { kind: "paragraph", text: "First para,\nsecond line." },
      { kind: "heading", level: 2, text: "1.1 Detail" },
      { kind: "paragraph", text: "Body." },
    ]);
  });
  it("returns nothing for missing text", () => {
    expect(legalBlocks(null)).toEqual([]);
    expect(legalBlocks("  ")).toEqual([]);
  });
});
