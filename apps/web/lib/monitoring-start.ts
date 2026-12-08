import * as Sentry from "@sentry/nextjs";
import { after } from "next/server";
import { DATA_COLLECTION, isNoise, monitoringSettings, scrubEvent } from "./monitoring";

/* Error monitoring start-up (SOW v2 B3) — the one place the monitoring library is
   switched on. The rules (when it is on, what is never sent) are in ./monitoring.ts.
   Loaded only by the Node server (see instrumentation.ts), never by the browser. */

export function startMonitoring() {
  const settings = monitoringSettings({
    VERCEL_ENV: process.env.VERCEL_ENV,
    SENTRY_DSN: process.env.SENTRY_DSN,
    NEXT_PUBLIC_SENTRY_DSN: process.env.NEXT_PUBLIC_SENTRY_DSN,
    VERCEL_GIT_COMMIT_SHA: process.env.VERCEL_GIT_COMMIT_SHA,
  });
  if (!settings) return;

  Sentry.init({
    ...settings,
    dataCollection: DATA_COLLECTION,
    // No trail of earlier log lines or outgoing calls attached to a report.
    maxBreadcrumbs: 0,
    // Every console.error in the code is an operator-follow-up line; report those too.
    integrations: [Sentry.captureConsoleIntegration({ levels: ["error"] })],
    beforeSend(event) {
      // Runtime notices are not failures: send nothing.
      if (isNoise(event as unknown as Parameters<typeof isNoise>[0])) return null;
      // Serverless: keep the request alive until the report is out. Outside a
      // request (start-up, background work) there is nothing to hold open.
      try {
        after(() => Sentry.flush(2000).catch(() => {}));
      } catch {
        /* not in a request */
      }
      // Edited in place; the library's own event type is wider than what the scrub reads.
      scrubEvent(event as unknown as Parameters<typeof scrubEvent>[0]);
      return event;
    },
  });
}
