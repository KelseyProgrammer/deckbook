const securityHeaders = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
];
import path from "node:path";
import { sourceMapsWanted } from "../../scripts/source-maps.mjs";

const nextConfig = {
  // Monorepo: trace server files from the repo root so the hoisted Prisma query
  // engine (node_modules/.pnpm/.../.prisma) is bundled into serverless functions.
  outputFileTracingRoot: path.join(import.meta.dirname, "../.."),
  // Prisma loads its engine via a runtime path static tracing can't see, so force-
  // include the .node engine into EVERY server route's bundle (pages + API), not
  // just /api. The pnpm-hoisted location is under the repo-root .pnpm store.
  outputFileTracingIncludes: {
    "/**": ["../../node_modules/.pnpm/@prisma+client*/node_modules/.prisma/client/*.node"],
  },
  transpilePackages: ["@deckbook/ui", "@deckbook/types", "@deckbook/payments", "@deckbook/db"],
  // Source maps for error reports (rules: scripts/source-maps.mjs). Node server code only,
  // production deployment only, written without a link in the built file ("hidden"), then
  // uploaded and deleted by scripts/upload-source-maps.mjs. Browser and edge code untouched.
  webpack(config, { dev, isServer, nextRuntime }) {
    if (!dev && isServer && nextRuntime === "nodejs" && sourceMapsWanted(process.env)) {
      config.devtool = "hidden-source-map";
    }
    return config;
  },
  async headers() {
    return [
      { source: "/(.*)", headers: securityHeaders },
      // Bundled fonts are versioned by folder (public/fonts/v1), so they never change in place.
      {
        source: "/fonts/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
    ];
  },
};
export default nextConfig;
