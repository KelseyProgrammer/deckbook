import { notFound } from "next/navigation";
import { Container } from "@deckbook/ui";
import { documentByKey, legalBlocks } from "../../../lib/legal-documents";

/* /legal/<key> — one of the client's legal documents, shown exactly as supplied
   (SOW v2 B2). The wording lives in lib/legal-documents.ts and is never written or
   altered here; this page only lays it out. A document that has not been supplied
   has no page (404). Public: these must be readable without an account. */

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  const doc = documentByKey(key);
  return { title: doc ? `${doc.title} — DECKBOOK` : "DECKBOOK" };
}

export default async function LegalDocumentPage({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  const doc = documentByKey(key);
  if (!doc) notFound();

  return (
    <main className="legal">
      <Container>
        <article className="legal__doc">
          <span className="eyebrow">DECKBOOK · VERSION {doc.version}</span>
          <h1 className="legal__title">{doc.title}</h1>
          {legalBlocks(doc.body).map((block, i) =>
            block.kind === "heading" ? (
              block.level === 1 ? (
                <h2 key={i} className="legal__h">{block.text}</h2>
              ) : (
                <h3 key={i} className="legal__h legal__h--sub">{block.text}</h3>
              )
            ) : (
              <p key={i} className="legal__p">{block.text}</p>
            ),
          )}
        </article>
      </Container>
    </main>
  );
}
