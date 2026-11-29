-- Legal document acceptance (SOW v2 B2). Additive only: one new column with a default
-- on "user" and one new table, so code deployed before this migration is unaffected.

-- AlterTable
ALTER TABLE "user" ADD COLUMN     "legalAccepted" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "legal_acceptance" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "documentKey" TEXT NOT NULL,
    "version" TEXT NOT NULL,
    "context" TEXT NOT NULL,
    "acceptedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "legal_acceptance_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "legal_acceptance_userId_idx" ON "legal_acceptance"("userId");
