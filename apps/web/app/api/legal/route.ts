import { publishedDocuments, signupDocuments } from "../../../lib/legal-documents";

/* GET /api/legal — which legal documents exist right now and which a new account must
   agree to (SOW v2 B2). Public, like the pages themselves. The mobile sign-up screen
   reads it; the web form gets the same list from the server render. Titles, versions
   and page paths only — the wording is served by /legal/<key>, never from here.
   Empty lists mean no document has been supplied yet: the apps then show no links and
   ask for nothing. */

export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json(
    {
      documents: publishedDocuments().map((d) => ({
        key: d.key,
        title: d.title,
        version: d.version,
        path: `/legal/${d.key}`,
      })),
      signupRequired: signupDocuments().map((d) => d.key),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
