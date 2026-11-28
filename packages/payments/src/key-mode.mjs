// Stripe key-mode guard (SOW v2 B1). Plain ESM on purpose: the same file is
// imported by the payments package at run time AND by scripts/check-stripe-keys.mjs
// during the Vercel build, so there is exactly one copy of these rules.
//
// Rules:
//  1. Every Stripe key that is set must carry a readable mode (test or live).
//  2. The secret key and the publishable key must be the same mode.
//  3. Live keys run only when STRIPE_LIVE_MODE=confirmed — set by hand once the
//     client's written go-ahead for live payments exists (SOW v2 §6.i).
//  4. Live keys never run on a Vercel deployment other than production.
// The webhook signing secret carries no mode; packages/payments/src/webhook.ts
// compares each event's livemode flag against the secret key instead.
// Messages name variables only — never a key value (D-1).

/**
 * @param {string | undefined | null} key
 * @returns {"test" | "live" | null}
 */
export function stripeKeyMode(key) {
  const m = /^(sk|rk|pk)_(test|live)_/.exec(key ?? "");
  return m ? /** @type {"test" | "live"} */ (m[2]) : null;
}

/**
 * Why this environment's Stripe configuration must not run — null means it may.
 * @param {Record<string, string | undefined>} env
 * @returns {string | null}
 */
export function stripeKeyModeProblem(env) {
  const secret = env.STRIPE_SECRET_KEY || "";
  const publishable = env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY || "";
  if (!secret && !publishable) return null;

  const secretMode = stripeKeyMode(secret);
  const publishableMode = stripeKeyMode(publishable);
  if (secret && !secretMode) {
    return "STRIPE_SECRET_KEY is set but is not a recognizable Stripe test or live key.";
  }
  if (publishable && !publishableMode) {
    return "NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY is set but is not a recognizable Stripe test or live key.";
  }
  if (secretMode && publishableMode && secretMode !== publishableMode) {
    return `STRIPE_SECRET_KEY (${secretMode}) and NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY (${publishableMode}) are in different modes.`;
  }

  const live = secretMode === "live" || publishableMode === "live";
  if (!live) return null;
  if (env.STRIPE_LIVE_MODE !== "confirmed") {
    return "Live Stripe keys are set but STRIPE_LIVE_MODE is not \"confirmed\". Live payments stay off until the client's written go-ahead (SOW v2 §6.i).";
  }
  if (env.VERCEL_ENV && env.VERCEL_ENV !== "production") {
    return `Live Stripe keys are set on a ${env.VERCEL_ENV} deployment. Live keys belong on production only.`;
  }
  return null;
}
