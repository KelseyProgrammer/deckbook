import { headers } from "next/headers";
import { auth } from "../../../../../../lib/auth";
import { isAdminEmail } from "../../../../../../lib/credential-rules";
import { adminSetTakedown } from "../../../../../../lib/crew-listings";

/* POST /api/admin/listings/[id]/takedown — `{ takenDown: boolean }`. Admin allowlist
   only; everyone else gets 404, so the route's existence stays hidden (same posture
   as /admin/*). The tool only: who uses it and when is the operator's decision. The
   crew member's own publish choice is left untouched, so a restore puts the listing
   back exactly as they had it. */

export const dynamic = "force-dynamic";

const notFound = () => new Response("not found", { status: 404 });

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth.api.getSession({ headers: await headers() });
  const email = (session?.user as { email?: string } | undefined)?.email ?? "";
  if (!isAdminEmail(email, process.env.ADMIN_EMAILS)) return notFound();

  let body: { takenDown?: unknown };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "bad request" }, { status: 400 });
  }
  if (typeof body?.takenDown !== "boolean") {
    return Response.json({ error: "takenDown must be true or false" }, { status: 400 });
  }

  const { id } = await params;
  const result = await adminSetTakedown(id, body.takenDown);
  if ("error" in result) return notFound();
  const l = result.listing;
  return Response.json(
    { id: l.id, published: l.published, takenDown: l.unlistedByAdminAt !== null },
    { headers: { "Cache-Control": "no-store" } },
  );
}
