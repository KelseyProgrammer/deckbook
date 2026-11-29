/* Legal documents and their acceptance (SOW v2 B2). This file is the ONE place the
   client's documents are placed and versioned. It holds NO legal wording of ours:
   every `body` below is null until DECKBOOK LLC supplies its attorney-approved text
   (SOW §6.i — legal drafting is the client's, never the developer's or an AI tool's).

   To publish a document: paste the supplied text into `body` EXACTLY as given, and set
   `version` to the identifier the client gives it (a date or a version number). From
   that deploy on:
     - the document has a public page at /legal/<key> and a link in the footer,
     - sign-up requires agreeing to every published document marked `acceptAtSignup`,
     - each new account's acceptance is recorded per document with that exact version
       and a timestamp (legal_acceptance table).
   To revise a document: change `body` AND `version` together. Earlier acceptances keep
   the version they were made against.

   While a document has no text, nothing is shown, asked or recorded for it — nobody
   is ever asked to agree to a document that does not exist.

   Pure module (no server imports): shared by the server, the sign-up form and tests. */

export type LegalDocumentKey = "terms" | "privacy" | "booking-agreement" | "cancellation-policy";

export type LegalDocument = {
  key: LegalDocumentKey;
  title: string;
  /** The client's identifier for this text. null = not supplied yet. */
  version: string | null;
  /** The client's text, verbatim. null = not supplied yet. Lines starting "# " / "## "
      render as headings; blank lines separate paragraphs; nothing else is interpreted. */
  body: string | null;
  /** Must a new account agree to this at sign-up? Which documents are accepted at
      sign-up (rather than, say, per booking) is the client's attorney's call —
      default is all four, the literal reading of SOW §2.i B2. */
  acceptAtSignup: boolean;
};

export const LEGAL_DOCUMENTS: LegalDocument[] = [
  { key: "terms", title: "Terms of Service", version: null, body: null, acceptAtSignup: true },
  { key: "privacy", title: "Privacy Policy", version: null, body: null, acceptAtSignup: true },
  { key: "booking-agreement", title: "Booking Agreement", version: null, body: null, acceptAtSignup: true },
  { key: "cancellation-policy", title: "Cancellation Policy", version: null, body: null, acceptAtSignup: true },
];

/** A document exists for users only when it has both a version and text. */
export function isPublished(d: LegalDocument): d is LegalDocument & { version: string; body: string } {
  return !!d.version?.trim() && !!d.body?.trim();
}

export function publishedDocuments(registry: LegalDocument[] = LEGAL_DOCUMENTS) {
  return registry.filter(isPublished);
}

/** What a new account must agree to right now. Empty until documents are supplied. */
export function signupDocuments(registry: LegalDocument[] = LEGAL_DOCUMENTS) {
  return publishedDocuments(registry).filter((d) => d.acceptAtSignup);
}

export function documentByKey(key: string, registry: LegalDocument[] = LEGAL_DOCUMENTS) {
  return publishedDocuments(registry).find((d) => d.key === key) ?? null;
}

/** "A", "A and B", "A, B and C". */
export function titleList(docs: { title: string }[]): string {
  const titles = docs.map((d) => d.title);
  if (titles.length <= 1) return titles.join("");
  return `${titles.slice(0, -1).join(", ")} and ${titles[titles.length - 1]}`;
}

/** The sign-up gate: null to proceed, or the message to refuse with. `accepted` must
    be a real `true` — and only when there is something to accept. */
export function signupAcceptanceError(accepted: unknown, docs: { title: string }[]): string | null {
  if (docs.length === 0 || accepted === true) return null;
  return `You must agree to the ${titleList(docs)} to create an account.`;
}

export type AcceptanceRow = {
  userId: string;
  documentKey: string;
  version: string;
  context: "SIGNUP";
  acceptedAt: Date;
};

/** One record per document agreed to, each with the exact version shown. */
export function acceptanceRows(
  userId: string,
  docs: { key: string; version: string }[],
  acceptedAt: Date,
): AcceptanceRow[] {
  return docs.map((d) => ({ userId, documentKey: d.key, version: d.version, context: "SIGNUP", acceptedAt }));
}

/** Why the registry must not ship as written — empty when it is consistent. Run by
    the unit tests, so a half-supplied document fails CI rather than reaching users. */
export function registryProblems(registry: LegalDocument[]): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const d of registry) {
    if (seen.has(d.key)) problems.push(`duplicate document key "${d.key}"`);
    seen.add(d.key);
    const hasText = !!d.body?.trim();
    const hasVersion = !!d.version?.trim();
    if (hasText && !hasVersion) problems.push(`"${d.key}" has text but no version`);
    if (hasVersion && !hasText) problems.push(`"${d.key}" has a version but no text`);
  }
  return problems;
}

export type LegalBlock = { kind: "heading"; level: 1 | 2; text: string } | { kind: "paragraph"; text: string };

/** The supplied text as headings and paragraphs — a display split only. No word,
    number or punctuation mark of the wording is added, removed or reordered. */
export function legalBlocks(body: string | null): LegalBlock[] {
  if (!body?.trim()) return [];
  const blocks: LegalBlock[] = [];
  let paragraph: string[] = [];
  const flush = () => {
    if (paragraph.length) blocks.push({ kind: "paragraph", text: paragraph.join("\n") });
    paragraph = [];
  };
  for (const line of body.split(/\r?\n/)) {
    const heading = /^(#{1,2}) (.+)$/.exec(line);
    if (heading) {
      flush();
      blocks.push({ kind: "heading", level: heading[1].length as 1 | 2, text: heading[2].trim() });
    } else if (line.trim() === "") {
      flush();
    } else {
      paragraph.push(line.trimEnd());
    }
  }
  flush();
  return blocks;
}
