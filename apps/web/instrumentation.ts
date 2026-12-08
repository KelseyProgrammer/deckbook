import type { Instrumentation } from "next";

/* Error monitoring hooks (SOW v2 B3). Next.js runs register() once per server
   instance and onRequestError for every request that throws (pages, route handlers,
   server actions). The rules are in lib/monitoring.ts, the start-up in
   lib/monitoring-start.ts.

   Node server only: the monitoring library is loaded on demand, so it stays out of
   the small edge bundle that runs the /account sign-in redirect. There is
   deliberately no browser monitoring file either — no monitoring code or request
   reaches a visitor's browser, and none ships in the phone app. */

export async function register() {
  // Written as a positive check so the build drops the import from the edge bundle.
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { startMonitoring } = await import("./lib/monitoring-start");
    startMonitoring();
  }
}

// A no-op while monitoring is off.
export const onRequestError: Instrumentation.onRequestError = async (...args) => {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { captureRequestError } = await import("@sentry/nextjs");
    captureRequestError(...args);
  }
};
