#!/usr/bin/env node
/**
 * check-stripe-keys.mjs — first step of apps/web's `vercel-build` (SOW v2 B1).
 * Fails the build when the Stripe keys in this environment are mixed test/live,
 * unreadable, live without STRIPE_LIVE_MODE=confirmed, or live outside
 * production. A failed build never replaces the running deployment, so a bad key
 * change cannot go live. Rules live in packages/payments/src/key-mode.mjs — the
 * same module the server checks at run time. Prints variable names, never values.
 *
 * Also runnable by hand: node --env-file=.env.local scripts/check-stripe-keys.mjs
 */
import { stripeKeyMode, stripeKeyModeProblem } from "../packages/payments/src/key-mode.mjs";

const problem = stripeKeyModeProblem(process.env);
if (problem) {
  console.error(`check-stripe-keys: REFUSED — ${problem}`);
  process.exit(1);
}
const mode =
  stripeKeyMode(process.env.STRIPE_SECRET_KEY) ??
  stripeKeyMode(process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY);
console.log(`check-stripe-keys: ok (${mode ? `${mode} mode` : "no Stripe keys set"}).`);
