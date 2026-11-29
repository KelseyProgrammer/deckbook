import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/* Admin take-down action (SOW v2 Addendum 1). The allowlist is re-checked inside
   the action, not just on the page — a crafted POST from a non-admin does nothing. */

const seams = vi.hoisted(() => ({
  sessionUser: vi.fn(),
  adminSetTakedown: vi.fn(),
  revalidatePath: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath: seams.revalidatePath }));
vi.mock("../../../lib/bookings", () => ({ sessionUser: seams.sessionUser }));
vi.mock("../../../lib/crew-listings", () => ({ adminSetTakedown: seams.adminSetTakedown }));

import { setListingTakedown } from "./actions";

const form = (entries: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(entries)) fd.append(k, v);
  return fd;
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("ADMIN_EMAILS", "ops@example.test");
  seams.sessionUser.mockResolvedValue({ id: "a1", email: "ops@example.test" });
  seams.adminSetTakedown.mockResolvedValue({ listing: { id: "p-1" } });
});
afterEach(() => vi.unstubAllEnvs());

describe("setListingTakedown", () => {
  it("does nothing for a signed-out caller or a non-admin", async () => {
    seams.sessionUser.mockResolvedValue(null);
    await setListingTakedown(form({ listingId: "p-1", takenDown: "1" }));
    seams.sessionUser.mockResolvedValue({ id: "u1", email: "crew@example.test" });
    await setListingTakedown(form({ listingId: "p-1", takenDown: "1" }));
    expect(seams.adminSetTakedown).not.toHaveBeenCalled();
    expect(seams.revalidatePath).not.toHaveBeenCalled();
  });

  it("takes down and restores, then refreshes every surface that shows the listing", async () => {
    await setListingTakedown(form({ listingId: "p-1", takenDown: "1" }));
    expect(seams.adminSetTakedown).toHaveBeenLastCalledWith("p-1", true);
    await setListingTakedown(form({ listingId: "p-1", takenDown: "0" }));
    expect(seams.adminSetTakedown).toHaveBeenLastCalledWith("p-1", false);
    const paths = seams.revalidatePath.mock.calls.map((c) => c[0]);
    for (const path of ["/admin/listings", "/directory", "/crew/p-1", "/account/listing"]) {
      expect(paths, path).toContain(path);
    }
  });

  it("refreshes nothing when the listing does not exist", async () => {
    seams.adminSetTakedown.mockResolvedValue({ error: "No such listing.", status: 404 });
    await setListingTakedown(form({ listingId: "nope", takenDown: "1" }));
    expect(seams.revalidatePath).toHaveBeenCalledTimes(1); // only the admin table itself
    expect(seams.revalidatePath).toHaveBeenCalledWith("/admin/listings");
  });
});
