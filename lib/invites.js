// Friend invite links: a one-time, expiring code that adds someone as a friend
// without a group link. Only a hash of the code is stored, so the database
// alone can't be used to redeem an invite. The code is shown to the inviter
// once and never includes contact details.
// Browser-safe: Web Crypto is available in the app and in Node 20+.

export const INVITE_TTL_DAYS = 7;
export const INVITE_TOKEN_BYTES = 24;

export async function hashInviteToken(token) {
  const bytes = new TextEncoder().encode(`waddle-friend-invite:${String(token || "")}`);
  const digest = new Uint8Array(await globalThis.crypto.subtle.digest("SHA-256", bytes));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function randomToken(bytes = INVITE_TOKEN_BYTES) {
  const values = globalThis.crypto.getRandomValues(new Uint8Array(bytes));
  let binary = "";
  for (const value of values) binary += String.fromCharCode(value);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

// Returns the code to show the inviter once, plus what to store.
export async function createInvite({ now = Date.now(), ttlDays = INVITE_TTL_DAYS } = {}) {
  const token = randomToken();
  return {
    token,
    tokenHash: await hashInviteToken(token),
    expiresAt: new Date(now + ttlDays * 24 * 60 * 60 * 1000).toISOString(),
  };
}

// Decides what happens when someone opens an invite. Pure, so the same rules
// can be checked here and in the database function.
export function redeemDecision({ invite, inviterId, callerId, now = Date.now() } = {}) {
  if (!invite) return "missing";
  if (!callerId) return "signed-out";
  if (invite.inviterId && invite.inviterId !== inviterId) return "missing";
  if (invite.redeemedAt) return "used";
  if (Date.parse(invite.expiresAt) <= now) return "expired";
  if (callerId === inviterId) return "self";
  return "ok";
}

export const INVITE_MESSAGES = {
  ok: "You're now friends.",
  already: "You're already friends.",
  used: "This invite has already been used. Ask for a new one.",
  expired: "This invite has expired. Ask for a new one.",
  self: "That's your own invite.",
  missing: "This invite link doesn't work.",
  "signed-out": "Sign in to accept this invite.",
};

// Saves a new invite for the signed-in inviter. Only the hash is stored; the
// returned code is shown to them once.
export async function createFriendInvite(client, userId, options = {}) {
  const invite = await createInvite(options);
  const { error } = await client.from("friend_link_invites").insert({
    inviter_id: userId,
    token_hash: invite.tokenHash,
    expires_at: invite.expiresAt,
  });
  if (error) throw new Error(error.message || "invite-failed");
  return { token: invite.token, expiresAt: invite.expiresAt };
}

// Redeems a code for the signed-in caller. The raw code is hashed here, so the
// database only ever compares hashes. Returns one of the INVITE_MESSAGES keys.
export async function redeemFriendInvite(client, token) {
  const { data, error } = await client.rpc("redeem_friend_invite", { p_token_hash: await hashInviteToken(token) });
  if (error) throw new Error(error.message || "invite-failed");
  return { result: data, message: INVITE_MESSAGES[data] || INVITE_MESSAGES.missing };
}

export const INVITE_PARAM = "fi";
// Where a code waits in this tab until the person is signed in.
export const PENDING_INVITE_KEY = "waddle-pending-invite";
const INVITE_CODE = /^[A-Za-z0-9_-]{20,64}$/;

// The link the inviter shares: the app's own address with the code in ?fi=.
export function inviteLinkFrom(token, origin) {
  return `${String(origin || "").replace(/\/$/, "")}/?${INVITE_PARAM}=${encodeURIComponent(token)}`;
}

// Takes a code from a search string, a pasted link or a bare code. Returns
// null for anything that isn't shaped like a code, so junk never reaches the
// database.
export function codeFromInput(input) {
  const text = String(input || "").trim();
  if (!text) return null;
  let candidate = text;
  try {
    const url = new URL(text, "https://waddle.invalid");
    if (url.searchParams.has(INVITE_PARAM)) candidate = url.searchParams.get(INVITE_PARAM);
  } catch {
    // Not a URL: treat the text as the code itself.
  }
  return INVITE_CODE.test(candidate) ? candidate : null;
}
