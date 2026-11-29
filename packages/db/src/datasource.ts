/* Which database may this process talk to? (SOW v2 B3 housekeeping.)

   The Neon integration assigns the production database variables to BOTH the
   Production and Preview environments on Vercel, and their values are hidden, so
   they cannot safely be edited from the CLI. Left alone, every pull-request preview
   reads and writes the production database. This guard is the protection in code:
   a deployment that is not production never uses those variables.

   - production (VERCEL_ENV=production): unchanged — Prisma reads its schema env vars.
   - no VERCEL_ENV (local development, CI, scripts): unchanged.
   - anything else Vercel runs (preview, development): uses PREVIEW_DATABASE_URL if
     one is set to a database of its own, otherwise a stand-in address nothing
     listens on, so every query fails fast instead of reaching production.

   To give previews a real database later: create a separate database (or a Neon
   branch), and set PREVIEW_DATABASE_URL for the Preview environment only. No code
   change. Pure module — no Prisma import — so it is unit-tested from apps/web. */

type Env = Record<string, string | undefined>;

/** Nothing listens here: a preview with no database of its own fails on its first query. */
export const PREVIEW_NO_DATABASE_URL =
  "postgresql://preview-has-no-database:none@127.0.0.1:1/none?connect_timeout=3";

const PRODUCTION_URL_VARS = [
  "POSTGRES_PRISMA_URL",
  "DATABASE_URL",
  "DATABASE_URL_UNPOOLED",
  "POSTGRES_URL",
  "POSTGRES_URL_NON_POOLING",
  "POSTGRES_URL_NO_SSL",
];

/** The URL to hand PrismaClient, or undefined to let it use the schema's env vars. */
export function resolveDatasourceUrl(env: Env): string | undefined {
  const vercelEnv = env.VERCEL_ENV;
  if (!vercelEnv || vercelEnv === "production") return undefined;

  const own = env.PREVIEW_DATABASE_URL?.trim();
  if (!own) return PREVIEW_NO_DATABASE_URL;
  // A "preview database" that is the production one again is the mistake this
  // guard exists to stop.
  const isProduction = PRODUCTION_URL_VARS.some((name) => env[name]?.trim() === own);
  return isProduction ? PREVIEW_NO_DATABASE_URL : own;
}
