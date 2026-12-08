import { supportContact } from "../../../lib/support-contact";

/* GET /api/support — the support address users can write to (SOW v2 A4). Public: the
   same address is printed in the website footer. The phone app's Account tab reads it.
   `email: null` means no address is set, and the app then shows no support row. */

export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json(
    { email: supportContact()?.email ?? null },
    { headers: { "Cache-Control": "no-store" } },
  );
}
