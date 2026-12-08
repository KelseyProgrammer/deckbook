import { describe, expect, it } from "vitest";
import { DATA_COLLECTION, isNoise, monitoringSettings, scrubEvent } from "./monitoring";

const DSN = "https://abc123@o1.ingest.sentry.io/42";

describe("monitoringSettings", () => {
  it("is off without a connection key", () => {
    expect(monitoringSettings({ VERCEL_ENV: "production" })).toBeNull();
    expect(monitoringSettings({ VERCEL_ENV: "production", SENTRY_DSN: "  " })).toBeNull();
  });

  it("is off everywhere except the production deployment", () => {
    expect(monitoringSettings({ SENTRY_DSN: DSN })).toBeNull();
    expect(monitoringSettings({ SENTRY_DSN: DSN, NODE_ENV: "production" })).toBeNull();
    expect(monitoringSettings({ SENTRY_DSN: DSN, VERCEL_ENV: "preview" })).toBeNull();
    expect(monitoringSettings({ SENTRY_DSN: DSN, VERCEL_ENV: "development" })).toBeNull();
  });

  it("is on in production with a key, from either variable name", () => {
    expect(monitoringSettings({ VERCEL_ENV: "production", SENTRY_DSN: DSN })).toEqual({
      dsn: DSN,
      environment: "production",
      release: undefined,
    });
    expect(monitoringSettings({ VERCEL_ENV: "production", NEXT_PUBLIC_SENTRY_DSN: ` ${DSN} ` })?.dsn).toBe(DSN);
  });

  it("labels reports with the deployed commit", () => {
    expect(
      monitoringSettings({ VERCEL_ENV: "production", SENTRY_DSN: DSN, VERCEL_GIT_COMMIT_SHA: "abc1234" })?.release,
    ).toBe("abc1234");
  });
});

describe("DATA_COLLECTION", () => {
  it("turns every category of personal or request data off", () => {
    expect(DATA_COLLECTION).toEqual({
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
      graphQL: { document: false, variables: false },
      genAI: { inputs: false, outputs: false },
      mcp: { inputs: false, outputs: false },
      databaseQueryData: false,
      queues: false,
      stackFrameVariables: false,
    });
  });
});

describe("scrubEvent", () => {
  it("removes the user, cookies, headers, request body and query string", () => {
    const out = scrubEvent({
      message: "boom",
      user: { id: "u1", email: "a@example.com", ip_address: "203.0.113.9" },
      request: {
        url: "https://deckbook-web.vercel.app/api/bookings?token=secret&x=1#frag",
        method: "POST",
        cookies: { session: "s" },
        headers: { cookie: "session=s", authorization: "Bearer x", "x-forwarded-for": "203.0.113.9" },
        data: { password: "p" },
        query_string: "token=secret&x=1",
        env: { REMOTE_ADDR: "203.0.113.9" },
      },
    });
    expect(out.user).toBeUndefined();
    expect(out.request).toEqual({ url: "https://deckbook-web.vercel.app/api/bookings", method: "POST" });
  });

  it("masks email addresses in the message and in error text", () => {
    const out = scrubEvent({
      message: "no account for Mate@Example.com today",
      logentry: { message: "sent to %s", params: ["boat@example.com"] },
      exception: { values: [{ type: "Error", value: "duplicate key (email)=(crew.person+1@example.co.uk)" }] },
    });
    expect(out.message).toBe("no account for [email] today");
    expect(out.logentry).toEqual({ message: "sent to %s", params: ["[email]"] });
    expect(out.exception?.values?.[0].value).toBe("duplicate key (email)=([email])");
  });

  it("masks email addresses in logged values, and drops them if they cannot be read", () => {
    const out = scrubEvent({
      extra: { arguments: ["sign-up failed for", { message: "x Deck.Hand@example.com y", code: 7 }] },
    });
    expect(out.extra).toEqual({ arguments: ["sign-up failed for", { message: "x [email] y", code: 7 }] });

    const loop: Record<string, unknown> = {};
    loop.self = loop;
    expect(scrubEvent({ extra: loop }).extra).toBeUndefined();
  });

  it("leaves an already clean event as it was, and never throws on odd shapes", () => {
    const clean = { message: "payout release failed for booking b1", level: "error" };
    expect(scrubEvent({ ...clean })).toEqual(clean);
    expect(scrubEvent({})).toEqual({});
    expect(scrubEvent({ request: {}, exception: { values: [{}] } })).toEqual({ request: {}, exception: { values: [{}] } });
    expect(scrubEvent({ request: { url: "not a url?x=1" } }).request).toEqual({ url: "not a url" });
  });
});

describe("isNoise", () => {
  const notice =
    "(node:8) ExperimentalWarning: vm.USE_MAIN_CONTEXT_DEFAULT_LOADER is an experimental feature and might change at any time";

  it("drops Node's own start-up notices, however they arrive", () => {
    expect(isNoise({ message: notice })).toBe(true);
    expect(isNoise({ logentry: { message: "(node:4123) DeprecationWarning: something old" } })).toBe(true);
    expect(isNoise({ exception: { values: [{ value: notice }] } })).toBe(true);
  });

  it("keeps real failures, including ones that merely mention a warning", () => {
    expect(isNoise({ message: "payout release failed for booking b1" })).toBe(false);
    expect(isNoise({ message: "health check: the database did not answer" })).toBe(false);
    expect(isNoise({ message: "refund failed: Warning: card declined (node:8)" })).toBe(false);
    expect(isNoise({ exception: { values: [{ value: "Can't reach database server" }] } })).toBe(false);
    expect(isNoise({})).toBe(false);
  });
});
