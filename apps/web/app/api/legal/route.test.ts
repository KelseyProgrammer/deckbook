import { beforeEach, describe, expect, it, vi } from "vitest";

const seams = vi.hoisted(() => ({ registry: [] as unknown[] }));
vi.mock("../../../lib/legal-documents", async (original) => {
  const real = await original<typeof import("../../../lib/legal-documents")>();
  return {
    ...real,
    publishedDocuments: () => real.publishedDocuments(seams.registry as never),
    signupDocuments: () => real.signupDocuments(seams.registry as never),
  };
});

import { GET } from "./route";

beforeEach(() => {
  seams.registry = [];
});

describe("GET /api/legal — what the apps show and ask for at sign-up", () => {
  it("is empty while no document has been supplied", async () => {
    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ documents: [], signupRequired: [] });
  });

  it("lists published documents with version and page path — never the text", async () => {
    seams.registry = [
      { key: "terms", title: "Terms of Service", version: "v1", body: "SECRET WORDING", acceptAtSignup: true },
      { key: "privacy", title: "Privacy Policy", version: null, body: null, acceptAtSignup: true },
      { key: "cancellation-policy", title: "Cancellation Policy", version: "v4", body: "x", acceptAtSignup: false },
    ];
    const res = await GET();
    const json = await res.json();
    expect(json).toEqual({
      documents: [
        { key: "terms", title: "Terms of Service", version: "v1", path: "/legal/terms" },
        { key: "cancellation-policy", title: "Cancellation Policy", version: "v4", path: "/legal/cancellation-policy" },
      ],
      signupRequired: ["terms"],
    });
    expect(JSON.stringify(json)).not.toContain("SECRET WORDING");
  });
});
