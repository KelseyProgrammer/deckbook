import { notFound } from "next/navigation";
import { Container } from "@deckbook/ui";
import { sessionUser } from "../../../lib/bookings";
import { isAdminEmail } from "../../../lib/credential-rules";
import { adminListingRows, type AdminListingRow } from "../../../lib/crew-listings";
import { setListingTakedown } from "./actions";

export const dynamic = "force-dynamic";

/* Admin listings (SOW v2 Addendum 1). Gate = ADMIN_EMAILS env allowlist; the page
   404s for everyone else and is linked from no public page. It shows which listings
   exist and their state, and offers one switch: take down / restore. It is a tool —
   when to use it is the operator's decision, not the platform's. By rule there is no
   column here that scores, counts or compares crew (M-2/P-4), and no decline or
   response figures (M-2). */

export const metadata = { title: "Listings — DECKBOOK" };

const ROLE_LABELS: Record<string, string> = {
  MATE: "Mate",
  DECKHAND: "Deckhand",
  CAPTAIN: "Captain",
  SECOND_CAPTAIN: "Second Captain",
  ENGINEER: "Engineer",
  COOK: "Cook",
  STEWARDESS: "Stewardess",
  SONAR_OPERATOR: "Sonar Operator",
};

const day = (d: Date) => d.toISOString().slice(0, 10);

function stateText(r: AdminListingRow): string {
  if (r.state === "TAKEN_DOWN") return `Taken down ${r.takenDownAt ? day(r.takenDownAt) : ""}`.trim();
  return r.state === "ON_BOARD" ? "On the board" : "Off the board (owner's choice)";
}

export default async function AdminListings() {
  const user = await sessionUser();
  if (!user || !isAdminEmail(user.email, process.env.ADMIN_EMAILS)) notFound();

  const rows = await adminListingRows();

  return (
    <main className="admincreds">
      <Container wide>
        <span className="eyebrow">ADMIN · LISTINGS</span>
        <h1>Crew listings</h1>
        <p>
          Every listing crew have created, oldest first. Taking a listing down removes it from the
          board and its public page. The owner&apos;s details and bookings are untouched, and
          restoring puts it back exactly as they left it.
        </p>
        <p className="adminlist__links">
          <a href="/admin/credentials">Credential review</a> · <a href="/admin/metrics">Metrics</a>
        </p>
        {rows.length === 0 ? (
          <p>No listings yet.</p>
        ) : (
          <table className="admincreds__table">
            <thead>
              <tr>
                <th>Listing</th><th>Port</th><th>Roles</th><th>Owner</th><th>Created</th><th>State</th><th></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td>
                    {r.state === "ON_BOARD" ? <a href={`/crew/${r.id}`}>{r.displayName}</a> : r.displayName}
                  </td>
                  <td>{r.homePort}</td>
                  <td>{r.roles.map((role) => ROLE_LABELS[role] ?? role).join(", ")}</td>
                  <td>{r.ownerEmail ?? "—"}</td>
                  <td>{day(r.createdAt)}</td>
                  <td>{stateText(r)}</td>
                  <td className="admincreds__acts adminlist__acts">
                    <form action={setListingTakedown}>
                      <input type="hidden" name="listingId" value={r.id} />
                      <input type="hidden" name="takenDown" value={r.state === "TAKEN_DOWN" ? "0" : "1"} />
                      <button className="btn btn--ghost-ink" type="submit">
                        {r.state === "TAKEN_DOWN" ? "Restore" : "Take down"}
                      </button>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Container>
    </main>
  );
}
