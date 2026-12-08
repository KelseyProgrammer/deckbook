/* Support contact (SOW v2 A4): one shared rule for what counts as a usable support
   address, so the website, the API and the phone app agree. Pure — no imports. */

export type SupportContact = { email: string; mailto: string };

// One plain address: no spaces, lists, angle brackets, quotes or mailto parameters.
const PLAIN_EMAIL = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/;

/** The address and its mailto link, or null when there is none to show. */
export function supportContactFor(email: unknown): SupportContact | null {
  if (typeof email !== "string") return null;
  const trimmed = email.trim();
  if (!PLAIN_EMAIL.test(trimmed)) return null;
  return { email: trimmed, mailto: `mailto:${trimmed}` };
}
