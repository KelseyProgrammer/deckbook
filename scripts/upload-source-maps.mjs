#!/usr/bin/env node
/**
 * upload-source-maps.mjs — last step of apps/web's `vercel-build` (SOW v2 B3).
 * Sends the Node server's source maps to the monitoring service so error reports show
 * real files and lines, then deletes every map from the build output so none is
 * deployed. Rules for when it runs: scripts/source-maps.mjs.
 *
 * Never fails the build: a deploy must not be blocked because the monitoring service is
 * unreachable. A failed upload only means reports stay as unreadable as before.
 * Prints variable names, never values. Run from apps/web.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { sourceMapsWanted, sourceMapUploadWanted } from "./source-maps.mjs";

const SERVER_DIR = join(".next", "server");
// The edge bundle (the /account sign-in redirect) is left exactly as Next.js builds it:
// not sent, not altered, and its own files are not deleted.
const isEdge = (name) => name.startsWith("edge-") || name.startsWith("middleware");
const EDGE_IGNORES = ["edge-*", "middleware*", "edge-chunks/"];

function deleteMaps(dir) {
  let n = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (isEdge(entry.name)) continue;
    if (entry.isDirectory()) n += deleteMaps(p);
    else if (entry.name.endsWith(".map")) {
      rmSync(p);
      n += 1;
    }
  }
  return n;
}

if (!sourceMapsWanted(process.env)) {
  console.log("upload-source-maps: not a production build with monitoring credentials — skipping.");
  process.exit(0);
}
if (!existsSync(SERVER_DIR)) {
  console.warn(`upload-source-maps: ${SERVER_DIR} not found — nothing to do.`);
  process.exit(0);
}

if (sourceMapUploadWanted(process.env)) {
  const target = `${process.env.SENTRY_ORG.trim()}/${process.env.SENTRY_PROJECT.trim()}`;
  const args = ["exec", "sentry-cli", "sourcemaps", "upload", target, SERVER_DIR, "--no-wait"];
  for (const pattern of EDGE_IGNORES) args.push("--ignore", pattern);
  // Same release label the running server puts on its reports (lib/monitoring.ts).
  const release = process.env.VERCEL_GIT_COMMIT_SHA?.trim();
  if (release) args.push("--release", release);
  const r = spawnSync("pnpm", args, { stdio: "inherit" });
  if (r.status === 0) console.log("upload-source-maps: uploaded.");
  else console.warn("upload-source-maps: UPLOAD FAILED — error reports will show built files, not source lines. The deploy continues.");
} else {
  console.log("upload-source-maps: DECKBOOK_SOURCE_MAPS=emit — maps written, nothing uploaded.");
}

console.log(`upload-source-maps: removed ${deleteMaps(SERVER_DIR)} source map file(s) from the build output.`);
