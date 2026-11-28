import Stripe from "stripe";
import { stripeKeyModeProblem } from "./key-mode.mjs";

let client: Stripe | null = null;

/** Lazy singleton: importing this package never requires env; calling it does.
    Every Stripe call goes through here, so the key-mode guard (SOW v2 B1,
    key-mode.mjs) stops mixed test/live keys and unconfirmed live keys before any
    request leaves the server. A refused configuration is never cached. */
export function stripeClient(): Stripe {
  if (!client) {
    const key = process.env.STRIPE_SECRET_KEY;
    if (!key) throw new Error("payments: STRIPE_SECRET_KEY is not set");
    const problem = stripeKeyModeProblem(process.env);
    if (problem) throw new Error(`payments: ${problem}`);
    client = new Stripe(key);
  }
  return client;
}
