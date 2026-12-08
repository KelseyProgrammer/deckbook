import { notFound } from "next/navigation";
import { Container } from "@deckbook/ui";
import { sessionUser } from "../../../lib/bookings";
import { isAdminEmail } from "../../../lib/credential-rules";
import { monitoringSettings } from "../../../lib/monitoring";
import { sendTestReport } from "./actions";

/* Admin monitoring page (SOW v2 B3): whether error monitoring is on for this
   deployment, and a button that sends one test report. Unlinked route, same gate as
   the other /admin pages. */

export const dynamic = "force-dynamic";

export const metadata = { title: "Monitoring — DECKBOOK" };

const RESULTS: Record<string, string> = {
  sent: "Test report sent. It should appear in the error monitor within a minute.",
  failed: "The test report did not leave the server in time. Try again; if it keeps failing, check the monitoring connection key.",
  off: "Nothing was sent: error monitoring is off on this deployment.",
};

export default async function AdminMonitoring({
  searchParams,
}: {
  searchParams: Promise<{ test?: string }>;
}) {
  const user = await sessionUser();
  if (!user || !isAdminEmail(user.email, process.env.ADMIN_EMAILS)) notFound();

  const on = monitoringSettings(process.env) !== null;
  const result = RESULTS[(await searchParams).test ?? ""];

  return (
    <main className="metrics">
      <Container wide>
        <span className="eyebrow">ADMIN · MONITORING</span>
        <h1>Error monitoring</h1>

        <div className="metrics__tiles">
          <div className="metrics__tile">
            <span className="eyebrow">STATUS</span>
            <p className="metrics__figure mono">{on ? "On" : "Off"}</p>
            <p className="metrics__note">
              {on
                ? "Server errors on this deployment are reported. No user details, cookies or request contents are sent."
                : "Reports are sent only from the production deployment, once a monitoring connection key is set."}
            </p>
          </div>
          <div className="metrics__tile">
            <span className="eyebrow">TEST</span>
            <form action={sendTestReport}>
              <button className="btn btn--brass" type="submit">
                Send a test report
              </button>
            </form>
            {result && (
              <p className="metrics__note" role="status">
                {result}
              </p>
            )}
          </div>
        </div>
      </Container>
    </main>
  );
}
