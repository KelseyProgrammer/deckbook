-- Crew-created listings (SOW v2 Addendum 1). Additive only: one new table, no
-- change to any existing table, so code deployed before this migration is unaffected.

-- CreateTable
CREATE TABLE "crew_listing" (
    "id" TEXT NOT NULL,
    "ownerUserId" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "roles" TEXT[],
    "homePort" TEXT NOT NULL,
    "regions" TEXT[],
    "yearsExperience" INTEGER NOT NULL DEFAULT 0,
    "fisheries" TEXT[],
    "vesselExperience" TEXT[],
    "dayRateUsd" INTEGER NOT NULL,
    "halfDayRateUsd" INTEGER,
    "tournamentRateUsd" INTEGER,
    "bio" TEXT NOT NULL DEFAULT '',
    "openDates" TEXT[],
    "published" BOOLEAN NOT NULL DEFAULT false,
    "unlistedByAdminAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "crew_listing_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "crew_listing_ownerUserId_key" ON "crew_listing"("ownerUserId");
