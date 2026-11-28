import type Stripe from "stripe";
import { stripeKeyMode } from "./key-mode.mjs";
import { stripeClient } from "./stripe";

/** Throws on a bad signature — the route maps that to a 400. Also throws when the
    event's mode differs from the secret key's: the signing secret carries no mode
    marker, so this is where a test endpoint's secret paired with live keys (or the
    reverse) is caught (SOW v2 B1). */
export function verifyStripeEvent(rawBody: string, signature: string): Stripe.Event {
  const secret = process.env.STRIPE_CONNECT_WEBHOOK_SECRET;
  if (!secret) throw new Error("payments: STRIPE_CONNECT_WEBHOOK_SECRET is not set");
  const event = stripeClient().webhooks.constructEvent(rawBody, signature, secret);
  const keyMode = stripeKeyMode(process.env.STRIPE_SECRET_KEY);
  const eventMode = event.livemode ? "live" : "test";
  if (keyMode && keyMode !== eventMode) {
    console.error(
      `stripe webhook: ${eventMode}-mode event ${event.id} rejected — the secret key is ${keyMode} mode`,
    );
    throw new Error("payments: webhook event mode does not match the secret key mode");
  }
  return event;
}
