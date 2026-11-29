import "server-only";
import { credentialOverrideMap, type PublicCredential } from "./credential-overrides";
import { listBoardProfiles, type RegistryProfile } from "./crew-registry";

/* The one board-assembly source: the directory page and GET /api/board must
   never disagree about what the public sees (V-1 board/profile agreement;
   V-2 — only PublicCredential fields ever cross this boundary). */

/* The profile shape lives in crew-registry.ts (seed listings and crew-created
   listings share it); it is wider than what the public feed carries — see
   toPublicProfile below, which chooses what leaves the server. */
export type BoardProfile = RegistryProfile;

/* mergeBoard passes untouched profiles through as shared references into the
   module-level seed array (via the registry) (see the `return c` branch below) — never mutate
   the objects it returns. boardData()'s projection (toPublicProfile) copies
   every field it keeps into a new object, so its output is safe to hand to
   callers/serialize even though mergeBoard's own output isn't. */
export function mergeBoard(
  profiles: BoardProfile[],
  overrides: Map<string, PublicCredential[]>
): BoardProfile[] {
  return profiles.map((c) =>
    overrides.has(c.id) ? { ...c, credentials: overrides.get(c.id)! as BoardProfile["credentials"] } : c
  );
}

/* Public projection (P-4/M-2): the feed carries exactly what the web renders —
   nothing more. stats.avgRating/responseRate exist in seed but are deliberately
   never rendered (no ratings-as-ranks); they must not leak through this API for
   a future client to build a leaderboard on. Allowlist, so new seed fields
   don't ship publicly by default. */
export function toPublicProfile(p: BoardProfile) {
  return {
    id: p.id,
    displayName: p.displayName,
    roles: p.roles,
    homePort: p.homePort,
    regions: p.regions,
    yearsExperience: p.yearsExperience,
    fisheries: p.fisheries,
    vesselExperience: p.vesselExperience,
    dayRateUsd: p.dayRateUsd,
    ...(p.halfDayRateUsd !== undefined ? { halfDayRateUsd: p.halfDayRateUsd } : {}),
    ...(p.tournamentRateUsd !== undefined ? { tournamentRateUsd: p.tournamentRateUsd } : {}),
    bio: p.bio,
    credentials: p.credentials,
    availability: p.availability,
    stats: { tripsCompleted: p.stats.tripsCompleted },
    synthetic: p.synthetic === true, // labelled wherever it renders (G-1)
  };
}
export type PublicBoardProfile = ReturnType<typeof toPublicProfile>;

export async function boardData(): Promise<PublicBoardProfile[]> {
  // Real listings plus (while switched on) the synthetic seed — crew-registry.ts.
  const all = await listBoardProfiles();
  // Fail loud on DB failure — a silent seed-only fallback would serve stale
  // verified state (V-1).
  const merged = mergeBoard(all, await credentialOverrideMap());
  return merged.map(toPublicProfile);
}
