/**
 * source-maps.mjs — when does a build make and upload server source maps? (SOW v2 B3.)
 *
 * Error reports name built files (".next/server/chunks/1391.js"). With source maps the
 * monitoring service can show the real file and line instead. Rules, in one place for
 * next.config.mjs and scripts/upload-source-maps.mjs:
 *
 * - Only the production deployment that can actually upload: VERCEL_ENV=production and
 *   SENTRY_AUTH_TOKEN, SENTRY_ORG and SENTRY_PROJECT all set. Previews, CI and local
 *   builds are built exactly as before.
 * - Node server code only. Nothing is added to browser files or the edge bundle, and no
 *   source map is ever served to a visitor: the maps are deleted after the upload.
 * - DECKBOOK_SOURCE_MAPS=emit makes a build write the maps without uploading — for
 *   checking the build by hand.
 */

const set = (v) => typeof v === "string" && v.trim() !== "";

/** True when this build should upload maps to the monitoring service. */
export function sourceMapUploadWanted(env) {
  return (
    env.VERCEL_ENV === "production" &&
    set(env.SENTRY_AUTH_TOKEN) &&
    set(env.SENTRY_ORG) &&
    set(env.SENTRY_PROJECT)
  );
}

/** True when the Node server build should write source maps at all. */
export function sourceMapsWanted(env) {
  return env.DECKBOOK_SOURCE_MAPS === "emit" || sourceMapUploadWanted(env);
}
