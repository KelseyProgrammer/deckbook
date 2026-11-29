import { headers } from "next/headers";
import { prisma } from "@deckbook/db";
import { auth } from "../../../lib/auth";
import { seedProfileIds } from "../../../lib/crew-registry";

export const dynamic = "force-dynamic";

/* Takes over a SEED profile — the demo bridge. Real crew create their own listing
   (POST /api/listing); this route answers 404 for everything once seed listings are
   switched off. */

export async function POST(req: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) return new Response("sign in required", { status: 401 });
  const user = session.user as { id: string; accountType?: string };
  if (user.accountType !== "CREW") {
    return Response.json({ error: "Only crew accounts can claim a profile." }, { status: 403 });
  }

  const { profileId } = (await req.json().catch(() => ({}))) as { profileId?: string };
  if (!profileId || !seedProfileIds().has(profileId)) {
    return Response.json({ error: "Unknown profile." }, { status: 404 });
  }

  const [mine, taken, docCount, bookingCount] = await Promise.all([
    prisma.crewProfileClaim.findUnique({ where: { userId: user.id } }),
    prisma.crewProfileClaim.findUnique({ where: { profileId } }),
    prisma.credentialDoc.count({ where: { profileId } }),
    prisma.booking.count({ where: { crewProfileId: profileId } }),
  ]);
  if (mine) return Response.json({ error: "You already drive a profile." }, { status: 409 });
  if (taken) return Response.json({ error: "This profile is already claimed." }, { status: 409 });
  if (docCount > 0) {
    // V-2: never hand a stranger's uploaded documents to a new owner via self-claim.
    return Response.json(
      { error: "This profile has documents on file and can't be claimed here." },
      { status: 409 }
    );
  }

  if (bookingCount > 0) {
    // Bookings are keyed to the profile, not the person. After an account deletion
    // frees a claim, a new claimant must never inherit the previous person's
    // booking ledger (D-1).
    return Response.json(
      { error: "This profile has booking history and can't be claimed here." },
      { status: 409 }
    );
  }

  try {
    await prisma.crewProfileClaim.create({ data: { userId: user.id, profileId } });
  } catch (err) {
    if ((err as { code?: string }).code === "P2002") {
      return Response.json({ error: "This profile is already claimed." }, { status: 409 });
    }
    throw err;
  }
  return Response.json({ ok: true, profileId });
}
