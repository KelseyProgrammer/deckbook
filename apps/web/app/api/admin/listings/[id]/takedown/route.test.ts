import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const seams = vi.hoisted(() => ({ getSession: vi.fn(), adminSetTakedown: vi.fn() }));
vi.mock("../../../../../../lib/auth", () => ({ auth: { api: { getSession: seams.getSession } } }));
vi.mock("../../../../../../lib/crew-listings", () => ({ adminSetTakedown: seams.adminSetTakedown }));
vi.mock("next/headers", () => ({ headers: vi.fn(async () => new Headers()) }));

import { POST } from "./route";

const call = (body: unknown, id = "p-1") =>
  POST(
    new Request("http://localhost/api/admin/listings/p-1/takedown", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ id }) },
  );

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("ADMIN_EMAILS", "ops@example.test");
  seams.getSession.mockResolvedValue({ user: { id: "a1", email: "ops@example.test" } });
  seams.adminSetTakedown.mockResolvedValue({
    listing: { id: "p-1", published: true, unlistedByAdminAt: new Date("2026-12-01T00:00:00Z") },
  });
});
afterEach(() => vi.unstubAllEnvs());

describe("POST /api/admin/listings/[id]/takedown", () => {
  it("404 for anyone who is not an allowlisted admin — existence stays hidden", async () => {
    seams.getSession.mockResolvedValue(null);
    expect((await call({ takenDown: true })).status).toBe(404);
    seams.getSession.mockResolvedValue({ user: { id: "u1", email: "crew@example.test" } });
    expect((await call({ takenDown: true })).status).toBe(404);
    vi.stubEnv("ADMIN_EMAILS", "");
    seams.getSession.mockResolvedValue({ user: { id: "a1", email: "ops@example.test" } });
    expect((await call({ takenDown: true })).status).toBe(404);
    expect(seams.adminSetTakedown).not.toHaveBeenCalled();
  });

  it("takes a listing down and restores it", async () => {
    const res = await call({ takenDown: true });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ id: "p-1", published: true, takenDown: true });
    expect(seams.adminSetTakedown).toHaveBeenCalledWith("p-1", true);
    await call({ takenDown: false });
    expect(seams.adminSetTakedown).toHaveBeenLastCalledWith("p-1", false);
  });

  it("400 unless takenDown is a real boolean", async () => {
    expect((await call({ takenDown: "true" })).status).toBe(400);
    expect((await call({})).status).toBe(400);
    expect(seams.adminSetTakedown).not.toHaveBeenCalled();
  });

  it("404 for an unknown listing", async () => {
    seams.adminSetTakedown.mockResolvedValue({ error: "No such listing.", status: 404 });
    expect((await call({ takenDown: true }, "nope")).status).toBe(404);
  });
});
