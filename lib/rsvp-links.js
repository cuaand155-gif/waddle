// One-tap RSVP links for push notifications ("Going" / "Can't make it" on the
// notification itself). Built the same way as the friend invite codes in
// lib/invites.js: the code is random, only a SHA-256 hash of it is stored, and
// it works once, for one person, for a short time.
//
// A link is bound to one account, one group, one plan and one occurrence, and
// one member of that group. Whoever holds it can answer for that member only;
// nothing in the request can name a different member. Pure except for hashing,
// so the same rules are checked in tests and on the server.
// Browser-safe: Web Crypto is available in the app and in Node 20+.

export const RSVP_LINK_TTL_HOURS = 12;
export const RSVP_LINK_BYTES = 24;
export const RSVP_LINK_PATTERN = /^[A-Za-z0-9_-]{20,64}$/;
export const RSVP_ANSWERS_FROM_LINK = ["yes", "no"];

export async function hashRsvpToken(token) {
  const bytes = new TextEncoder().encode(`waddle-rsvp-link:${String(token || "")}`);
  const digest = new Uint8Array(await globalThis.crypto.subtle.digest("SHA-256", bytes));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function randomToken(bytes = RSVP_LINK_BYTES) {
  const values = globalThis.crypto.getRandomValues(new Uint8Array(bytes));
  let binary = "";
  for (const value of values) binary += String.fromCharCode(value);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** A new link for one person's notification: the token goes in the push, only its hash is stored. */
export async function createRsvpLink({ now = Date.now(), ttlHours = RSVP_LINK_TTL_HOURS } = {}) {
  const token = randomToken();
  return {
    token,
    tokenHash: await hashRsvpToken(token),
    expiresAt: new Date(now + ttlHours * 60 * 60 * 1000).toISOString(),
  };
}

/**
 * What happens when a link is used. `link` is the stored row in camelCase:
 * { userId, slug, planId, memberId, occurrenceAt, expiresAt, usedAt }.
 * `callerId` is the signed-in account, or null for a tap from a notification
 * (which carries no sign-in): then only the link's own person can be answered for.
 */
export function rsvpLinkDecision({ link, callerId = null, now = Date.now() } = {}) {
  if (!link) return "missing";
  if (callerId && callerId !== link.userId) return "other-person";
  if (link.usedAt) return "used";
  if (Date.parse(link.expiresAt) <= now) return "expired";
  return "ok";
}

export const RSVP_LINK_MESSAGES = {
  ok: "Saved.",
  missing: "This link doesn't work. Open Waddle to answer.",
  "other-person": "This link is for someone else.",
  used: "This was already answered. Open Waddle to change it.",
  expired: "This link has expired. Open Waddle to answer.",
};

/** Maps a database row (snake_case, from push_rsvp_tokens) to the shape rsvpLinkDecision reads. */
export function rsvpLinkFromRow(row) {
  if (!row) return null;
  return {
    userId: row.user_id,
    slug: row.slug,
    planId: row.plan_id,
    memberId: row.member_id,
    occurrenceAt: row.occurrence_at,
    expiresAt: row.expires_at,
    usedAt: row.used_at || null,
  };
}
