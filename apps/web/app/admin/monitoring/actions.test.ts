import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/* Admin "send a test report" action (SOW v2 B3). Allowlist re-checked inside the
   action; a non-admin POST sends nothing. */

const seams = vi.hoisted(() => ({
  sessionUser: vi.fn(),
  captureMessage: vi.fn(),
  flush: vi.fn(),
  getClient: vi.fn(),
  redirect: vi.fn(),
}));
vi.mock("next/navigation", () => ({ redirect: seams.redirect }));
vi.mock("../../../lib/bookings", () => ({ sessionUser: seams.sessionUser }));
vi.mock("@sentry/nextjs", () => ({
  captureMessage: seams.captureMessage,
  flush: seams.flush,
  getClient: seams.getClient,
}));

import { sendTestReport } from "./actions";

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("ADMIN_EMAILS", "ops@example.test");
  seams.sessionUser.mockResolvedValue({ id: "a1", email: "ops@example.test" });
  seams.getClient.mockReturnValue({});
  seams.flush.mockResolvedValue(true);
});
afterEach(() => vi.unstubAllEnvs());

describe("sendTestReport", () => {
  it("does nothing for a signed-out caller or a non-admin", async () => {
    seams.sessionUser.mockResolvedValue(null);
    await sendTestReport();
    seams.sessionUser.mockResolvedValue({ id: "u1", email: "someone@example.test" });
    await sendTestReport();
    expect(seams.captureMessage).not.toHaveBeenCalled();
    expect(seams.redirect).not.toHaveBeenCalled();
  });

  it("sends one labelled test report, waits for it to leave, and says so", async () => {
    await sendTestReport();
    expect(seams.captureMessage).toHaveBeenCalledTimes(1);
    expect(seams.captureMessage.mock.calls[0][0]).toMatch(/^DECKBOOK monitoring test/);
    expect(seams.flush).toHaveBeenCalled();
    expect(seams.redirect).toHaveBeenCalledWith("/admin/monitoring?test=sent");
  });

  it("says the report did not leave when sending times out", async () => {
    seams.flush.mockResolvedValue(false);
    await sendTestReport();
    expect(seams.redirect).toHaveBeenCalledWith("/admin/monitoring?test=failed");
  });

  it("sends nothing and says monitoring is off when it is off", async () => {
    seams.getClient.mockReturnValue(undefined);
    await sendTestReport();
    expect(seams.captureMessage).not.toHaveBeenCalled();
    expect(seams.redirect).toHaveBeenCalledWith("/admin/monitoring?test=off");
  });
});
