import "server-only";
import { prisma } from "@deckbook/db";
import { LEGAL_DOCUMENTS, acceptanceRows, signupDocuments, type LegalDocument } from "./legal-documents";

/* Recording acceptance (SOW v2 B2). Called from Better Auth's user-create hook
   (lib/auth.ts) once the account exists. Which documents, and which versions, come
   from lib/legal-documents.ts — the same list the sign-up form showed and the
   before-hook required. */

/** Write one legal_acceptance row per document the new account agreed to. Returns
    how many were written. Never throws: the account already exists at this point, so
    failing here would leave a user who cannot sign up again. A failed write is logged
    by user id only (D-1) and the user row's `legalAccepted` flag with its creation
    time remains as the backstop record. */
export async function recordSignupAcceptance(
  userId: string,
  registry: LegalDocument[] = LEGAL_DOCUMENTS,
  acceptedAt: Date = new Date(),
): Promise<number> {
  const rows = acceptanceRows(userId, signupDocuments(registry), acceptedAt);
  if (rows.length === 0) return 0;
  try {
    const { count } = await prisma.legalAcceptance.createMany({ data: rows });
    return count;
  } catch {
    console.error(`legal acceptance: could not record sign-up acceptance for user ${userId} — operator follow-up`);
    return 0;
  }
}
