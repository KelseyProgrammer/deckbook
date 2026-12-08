/* Error monitoring (SOW v2 B3) — the rules, with no monitoring library in them.

   What is reported: server-side failures on the PRODUCTION deployment only — a request
   that throws, and every line the code already logs with console.error (payout release
   failures, refund races, webhook problems, "operator follow-up" notes).

   What is never sent (D-1, D-3, P-1): who the user is, their IP address, cookies,
   request headers, request bodies, query strings, database values, local variables.
   Two layers enforce that: DATA_COLLECTION switches each category off in the library,
   and scrubEvent strips the same things from every report just before it leaves, so a
   library default changing in an upgrade cannot quietly start sending them.

   Nothing is collected in the browser or in the phone app: no monitoring code ships to
   either. Preview deployments and local runs never report.

   Pure module: shared by instrumentation, the health check and tests. */

export type MonitoringEnv = Partial<
  Record<"VERCEL_ENV" | "NODE_ENV" | "SENTRY_DSN" | "NEXT_PUBLIC_SENTRY_DSN" | "VERCEL_GIT_COMMIT_SHA", string | undefined>
>;

export type MonitoringSettings = { dsn: string; environment: "production"; release: string | undefined };

/** The settings to start monitoring with, or null when it must stay off. */
export function monitoringSettings(env: MonitoringEnv): MonitoringSettings | null {
  if (env.VERCEL_ENV !== "production") return null;
  const dsn = (env.SENTRY_DSN ?? env.NEXT_PUBLIC_SENTRY_DSN ?? "").trim();
  if (!dsn) return null;
  return { dsn, environment: "production", release: env.VERCEL_GIT_COMMIT_SHA?.trim() || undefined };
}

/** Every category the library can collect about a person or a request: off. */
export const DATA_COLLECTION = {
  userInfo: false,
  cookies: false,
  httpHeaders: false,
  httpBodies: [] as never[],
  urlQueryParams: false,
  graphQL: { document: false, variables: false },
  genAI: { inputs: false, outputs: false },
  mcp: { inputs: false, outputs: false },
  databaseQueryData: false,
  queues: false,
  stackFrameVariables: false,
};

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g;
const maskEmails = (text: string) => text.replace(EMAIL, "[email]");

type ScrubbableEvent = {
  message?: string;
  logentry?: { message?: string; params?: unknown[] };
  user?: unknown;
  request?: Record<string, unknown>;
  exception?: { values?: { value?: string }[] };
  extra?: Record<string, unknown>;
};

// Node prints its own notices ("(node:8) ExperimentalWarning: ...") through the error
// channel on every server start. They are not failures of the site.
const NODE_NOTICE = /^\s*\(node:\d+\) \w*Warning:/;

/** True for reports that are runtime noise, not a failure — these are not sent. */
export function isNoise(event: ScrubbableEvent): boolean {
  const texts = [
    event.message,
    event.logentry?.message,
    ...(event.exception?.values ?? []).map((v) => v.value),
  ];
  return texts.some((t) => typeof t === "string" && NODE_NOTICE.test(t));
}

/** The last check before a report leaves: no user, no request contents, no email addresses. */
export function scrubEvent<E extends ScrubbableEvent>(event: E): E {
  delete event.user;

  if (event.request) {
    const kept: Record<string, unknown> = {};
    if (typeof event.request.url === "string") kept.url = event.request.url.split(/[?#]/)[0];
    if (typeof event.request.method === "string") kept.method = event.request.method;
    event.request = kept;
  }

  if (typeof event.message === "string") event.message = maskEmails(event.message);
  if (event.logentry) {
    if (typeof event.logentry.message === "string") event.logentry.message = maskEmails(event.logentry.message);
    if (Array.isArray(event.logentry.params)) {
      event.logentry.params = event.logentry.params.map((p) => (typeof p === "string" ? maskEmails(p) : p));
    }
  }
  for (const ex of event.exception?.values ?? []) {
    if (typeof ex.value === "string") ex.value = maskEmails(ex.value);
  }
  // Logged values ride along here (the arguments of a console.error call).
  if (event.extra) {
    try {
      event.extra = JSON.parse(maskEmails(JSON.stringify(event.extra)));
    } catch {
      delete event.extra;
    }
  }
  return event;
}
