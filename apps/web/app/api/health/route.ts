import { prisma } from "@deckbook/db";
import { unstable_cache } from "next/cache";

/* GET /api/health — is the site up and can it reach its database? (SOW v2 B3.)
   The uptime monitor calls this. 200 `{ ok: true }` when a trivial query answers;
   503 `{ ok: false }` when it does not. Public and deliberately bare: no version,
   no error text, nothing about the database.

   The database is asked at most once every DATABASE_CHECK_SECONDS; calls in between
   reuse the last good answer. The monitor calls every minute, and a database queried
   every minute never goes to sleep: on 12/26/2026 that used up the plan's monthly
   compute allowance and the provider paused the database. The gap must stay well above
   the database's idle time before it sleeps (5 minutes). Cost: a database-only outage
   can take up to that long to show here; a site outage still shows at once.
   A failed check is never kept, so recovery shows on the next call. */

export const dynamic = "force-dynamic";

const DATABASE_CHECK_SECONDS = 30 * 60;

const databaseAnswers = unstable_cache(
  async () => {
    await prisma.$queryRaw`SELECT 1`;
    return true;
  },
  ["health-database-check"],
  { revalidate: DATABASE_CHECK_SECONDS },
);

// One report per outage (per running instance), not one per monitor call: the error
// monitor has a monthly allowance too.
let outageReported = false;

const answer = (ok: boolean) =>
  Response.json({ ok }, { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } });

export async function GET() {
  try {
    await databaseAnswers();
    outageReported = false;
    return answer(true);
  } catch {
    if (!outageReported) {
      // Logged with console.error so the error monitor reports it as well.
      console.error("health check: the database did not answer");
      outageReported = true;
    }
    return answer(false);
  }
}
