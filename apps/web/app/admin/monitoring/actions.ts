"use server";

import * as Sentry from "@sentry/nextjs";
import { redirect } from "next/navigation";
import { sessionUser } from "../../../lib/bookings";
import { isAdminEmail } from "../../../lib/credential-rules";

/* Send one labelled test report to the error monitor (SOW v2 B3 — the go-live
   checklist asks for "a test error received"). Allowlist re-checked in the action,
   same posture as the other admin actions. The report carries no user detail. */

export async function sendTestReport(): Promise<void> {
  const user = await sessionUser();
  if (!user || !isAdminEmail(user.email, process.env.ADMIN_EMAILS)) return;

  if (!Sentry.getClient()) return redirect("/admin/monitoring?test=off");

  Sentry.captureMessage(`DECKBOOK monitoring test — sent from the admin page at ${new Date().toISOString()}`, "error");
  const left = await Sentry.flush(5000).catch(() => false);
  redirect(`/admin/monitoring?test=${left ? "sent" : "failed"}`);
}
