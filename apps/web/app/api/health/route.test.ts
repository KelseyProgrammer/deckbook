import { beforeEach, describe, expect, it, vi } from "vitest";

/* The health check must not keep the database awake: the uptime monitor calls it every
   minute, and a database that is queried every minute never sleeps (12/26/2026: that used
   up the plan's monthly compute allowance and the provider paused the database). */

const queryRaw = vi.fn();
vi.mock("@deckbook/db", () => ({ prisma: { $queryRaw: (...args: unknown[]) => queryRaw(...args) } }));

// Stand-in for Next's shared data cache: keeps a successful result, never a thrown one.
const cacheOptions: { revalidate?: number }[] = [];
let cached: { value: unknown } | null = null;
vi.mock("next/cache", () => ({
  unstable_cache: (fn: () => Promise<unknown>, _keys: string[], options: { revalidate?: number }) => {
    cacheOptions.push(options);
    return async () => {
      if (!cached) cached = { value: await fn() };
      return cached.value;
    };
  },
}));

const load = async () => (await import("./route")).GET;

beforeEach(() => {
  vi.resetModules();
  vi.restoreAllMocks();
  queryRaw.mockReset();
  cacheOptions.length = 0;
  cached = null;
});

describe("GET /api/health", () => {
  it("answers 200 and asks the database once across many calls", async () => {
    queryRaw.mockResolvedValue([{ "?column?": 1 }]);
    const GET = await load();
    for (let i = 0; i < 30; i++) {
      const res = await GET();
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ ok: true });
    }
    expect(queryRaw).toHaveBeenCalledTimes(1);
  });

  it("keeps a good answer for 30 minutes — longer than the database's idle time before it sleeps", async () => {
    await load();
    expect(cacheOptions).toEqual([{ revalidate: 30 * 60 }]);
  });

  it("answers 503 when the database does not answer, and never keeps that answer", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    queryRaw.mockRejectedValueOnce(new Error("down")).mockResolvedValue([]);
    const GET = await load();
    const down = await GET();
    expect(down.status).toBe(503);
    expect(await down.json()).toEqual({ ok: false });
    expect((await GET()).status).toBe(200);
  });

  it("reports an outage once, not once per call", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    queryRaw.mockRejectedValue(new Error("down"));
    const GET = await load();
    for (let i = 0; i < 30; i++) expect((await GET()).status).toBe(503);
    expect(error).toHaveBeenCalledTimes(1);
  });

  it("reports again after a recovery", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    queryRaw.mockRejectedValueOnce(new Error("down"));
    const GET = await load();
    await GET();
    queryRaw.mockResolvedValueOnce([]);
    await GET();
    cached = null;
    queryRaw.mockRejectedValueOnce(new Error("down"));
    await GET();
    expect(error).toHaveBeenCalledTimes(2);
  });
});
