// Pure helpers for legal-document acceptance at sign-up (SOW v2 B2). No RN imports.
// The wire shape mirrors GET /api/legal (apps/web/app/api/legal/route.ts). The app
// never holds document wording: it shows titles and opens the web pages.

export type LegalDoc = { key: string; title: string; url: string };

export type LegalState = { kind: "loading" } | { kind: "error" } | { kind: "ready"; docs: LegalDoc[] };

/** The documents a new account must agree to, from the server's answer. */
export function signupLegalDocs(response: unknown, webUrl = ""): LegalDoc[] {
  const r = response as { documents?: unknown; signupRequired?: unknown } | null;
  if (!r || !Array.isArray(r.documents) || !Array.isArray(r.signupRequired)) return [];
  const required = new Set(r.signupRequired.filter((k): k is string => typeof k === "string"));
  const docs: LegalDoc[] = [];
  for (const d of r.documents as { key?: unknown; title?: unknown; path?: unknown }[]) {
    if (typeof d?.key !== "string" || typeof d.title !== "string" || typeof d.path !== "string") continue;
    if (required.has(d.key)) docs.push({ key: d.key, title: d.title, url: `${webUrl}${d.path}` });
  }
  return docs;
}

/** Sign-up waits until the app knows what must be agreed to, and — when something
    must — until the box is ticked. The server enforces the same rule regardless. */
export function signupReady(state: LegalState, legalAccepted: boolean): boolean {
  if (state.kind !== "ready") return false;
  return state.docs.length === 0 || legalAccepted;
}
