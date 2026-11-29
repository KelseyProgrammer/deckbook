import { describe, expect, it } from "vitest";
import { PREVIEW_NO_DATABASE_URL, resolveDatasourceUrl } from "@deckbook/db/src/datasource";

/* B3 housekeeping: Preview deployments carry the production database variables
   (the Neon integration assigns them to Production + Preview and their values are
   hidden). This guard is what keeps a preview build off the production database. */

const PROD = "postgresql://user:secret@prod-host.example/neondb";

describe("resolveDatasourceUrl — which database may this process use?", () => {
  it("production uses the configured database, untouched", () => {
    expect(resolveDatasourceUrl({ VERCEL_ENV: "production", POSTGRES_PRISMA_URL: PROD })).toBeUndefined();
  });

  it("local development and CI (no VERCEL_ENV) are untouched", () => {
    expect(resolveDatasourceUrl({ POSTGRES_PRISMA_URL: "postgresql://deckbook:deckbook@localhost:5432/deckbook_dev" })).toBeUndefined();
    expect(resolveDatasourceUrl({})).toBeUndefined();
  });

  it("a preview deployment never gets the production URL, even though it is set", () => {
    const url = resolveDatasourceUrl({ VERCEL_ENV: "preview", POSTGRES_PRISMA_URL: PROD, DATABASE_URL: PROD });
    expect(url).toBe(PREVIEW_NO_DATABASE_URL);
    expect(url).not.toContain("prod-host");
  });

  it("a preview deployment uses its own database when one is provided", () => {
    const own = "postgresql://user:pw@preview-host.example/preview";
    expect(resolveDatasourceUrl({ VERCEL_ENV: "preview", POSTGRES_PRISMA_URL: PROD, PREVIEW_DATABASE_URL: own })).toBe(own);
  });

  it("refuses a 'preview database' that is just the production one again", () => {
    expect(resolveDatasourceUrl({ VERCEL_ENV: "preview", POSTGRES_PRISMA_URL: PROD, PREVIEW_DATABASE_URL: PROD })).toBe(PREVIEW_NO_DATABASE_URL);
    expect(resolveDatasourceUrl({ VERCEL_ENV: "preview", DATABASE_URL_UNPOOLED: PROD, PREVIEW_DATABASE_URL: PROD })).toBe(PREVIEW_NO_DATABASE_URL);
    expect(resolveDatasourceUrl({ VERCEL_ENV: "preview", PREVIEW_DATABASE_URL: "   " })).toBe(PREVIEW_NO_DATABASE_URL);
  });

  it("Vercel's own development environment is treated like preview", () => {
    expect(resolveDatasourceUrl({ VERCEL_ENV: "development", POSTGRES_PRISMA_URL: PROD })).toBe(PREVIEW_NO_DATABASE_URL);
  });

  it("the stand-in URL points nowhere reachable", () => {
    expect(PREVIEW_NO_DATABASE_URL).toMatch(/^postgresql:\/\/[^@]+@127\.0\.0\.1:1\//);
  });
});
