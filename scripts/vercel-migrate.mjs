#!/usr/bin/env node
/**
 * vercel-migrate.mjs — the migrate step of apps/web's `vercel-build`.
 * Applies pending Prisma migrations ONLY on a production deployment. Preview
 * deployments share the production database variables (docs/SOW-V2-AUDIT.md,
 * housekeeping), so a pull request that carries a migration must never apply it
 * just by being opened — that happened once, on 11/25/2026.
 */
import { spawnSync } from "node:child_process";

const env = process.env.VERCEL_ENV ?? "(unset)";
if (env !== "production") {
  console.log(`vercel-migrate: VERCEL_ENV=${env} — skipping prisma migrate deploy (production only).`);
  process.exit(0);
}
console.log("vercel-migrate: production deployment — applying pending migrations.");
const r = spawnSync("pnpm", ["--filter", "@deckbook/db", "exec", "prisma", "migrate", "deploy"], {
  stdio: "inherit",
});
process.exit(r.status ?? 1);
