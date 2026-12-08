import { prisma } from "@deckbook/db";

/* GET /api/health — is the site up and can it reach its database? (SOW v2 B3.)
   The uptime monitor calls this. 200 `{ ok: true }` when a trivial query answers;
   503 `{ ok: false }` when it does not. Public and deliberately bare: no version,
   no error text, nothing about the database. */

export const dynamic = "force-dynamic";

const answer = (ok: boolean) =>
  Response.json({ ok }, { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } });

export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return answer(true);
  } catch {
    // Logged with console.error so the error monitor reports it as well.
    console.error("health check: the database did not answer");
    return answer(false);
  }
}
