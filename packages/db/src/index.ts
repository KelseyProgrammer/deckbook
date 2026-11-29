import { PrismaClient } from "@prisma/client";
import { PREVIEW_NO_DATABASE_URL, resolveDatasourceUrl } from "./datasource";

// Single client per process; Next.js dev hot-reload would otherwise open a new
// connection pool on every recompile.
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

// Preview deployments must never use the production database — see ./datasource.ts.
const datasourceUrl = resolveDatasourceUrl(process.env);
if (datasourceUrl === PREVIEW_NO_DATABASE_URL) {
  console.warn("db: this is not a production deployment and has no database of its own — queries will fail (packages/db/src/datasource.ts)");
}

export const prisma =
  globalForPrisma.prisma ?? new PrismaClient(datasourceUrl ? { datasourceUrl } : undefined);

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;

export type { User, Session, Account, Verification, Booking, CrewProfileClaim, CredentialDoc, CrewListing, LegalAcceptance } from "@prisma/client";
