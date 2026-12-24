// Shared workspace persistence.
//
//   GET  /api/workspace?slug=weekend-crew  -> { slug, state, rev, persisted }
//   PUT  /api/workspace?slug=weekend-crew  -> { slug, state, rev, persisted }
//   POST /api/workspace?slug=weekend-crew  -> one action (below)
//
// Without SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY the handler answers with
// a demo workspace and reports persisted:false, which is what makes the app
// usable on static hosting without pretending that edits are being saved.
//
// With a database, every group except the demo needs either a signed-in caller
// or the group's invite link:
//
//   * Signed in (Authorization: Bearer <Supabase token>): the whole group, as
//     before. Members save with PUT.
//   * Invite link (X-Waddle-Invite: <code>): a guest. Without a guest token the
//     answer is only { join: { name } } so they can enter a name; with a valid
//     one (X-Waddle-Guest: <token>) it is the guest view from lib/guests.js:
//     busy/free and the plan, never event names, places, emails or secrets.
//     A signed-in visitor who is not in the group yet also gets
//     join.memberOffer: true, so the page can offer "Join as <name>" (a member)
//     or "Join as a guest instead". Locked groups never get that offer.
//   * Neither: 401 with signIn:true and nothing about the group, not even
//     whether it exists. The demo stays open so people can try the app.
//
// Guests never write the whole document. They POST one action, which the
// server applies to their own row and votes only:
//   { action: "guest-join",   invite, token, name, memberId? }
//   { action: "guest-update", invite, token, self?, timeVotes?, rsvp?, ideaVotes?, comments? }
// A signed-in person who is not in the group joins as themselves through the
// invite link (their account id is recorded; a locked group refuses them):
//   { action: "member-join", invite, name }   (Authorization: Bearer <token>)
// Owners (signed in) manage the link and guests:
//   { action: "invite-revoke" } | { action: "invite-renew" } | { action: "guest-remove", memberId }
//
// `rev` is the row's updated_at. A PUT sends the rev it read and the update
// only lands if the row still carries it, so two people editing at once get a
// 409 with the current state instead of silently overwriting each other.
// Actions do the same compare-and-swap and simply retry.

import { LIMITS, createDemoState, createId, normalizeWorkspaceState, slugify, stateTooLarge } from "../lib/planner.js";
import { DEMO_SLUG, placeholderName } from "../lib/checklist.js";
import {
  GUEST_LIMITS,
  addGuest,
  applyGuestUpdate,
  countWrite,
  guestForToken,
  guestView,
  hashToken,
  inviteIsLive,
  isGuestToken,
  memberView,
  newInviteCode,
  removeGuest,
} from "../lib/guests.js";
import { accountFromToken, bearer, config, send, userFromToken } from "./_supabase.js";
import { mergeMemberComments } from "../lib/hangout.js";
import { mergeMemberMemories, mergeStamps } from "../lib/together.js";
import { mergeMemberPlaces } from "../lib/places.js";
import { mergeMemberBill } from "../lib/split.js";
import { mergeSomedayOrganizers, mergeSomedayProposals } from "../lib/someday.js";
import { markDepartures, mergeMemberRsvp, recordHangouts } from "../lib/hangout-history.js";
import { joinAsAccount, normalizeEmail, resolveMembership } from "../lib/membership.js";
import { insertRow, loadRow, saveIfUnchanged, updateRow } from "./_store.js";
import { countMetric } from "./_metrics.js";

// Room for a full-size state (LIMITS.stateBytes) plus the request wrapper.
const MAX_BODY_BYTES = 2 * 1024 * 1024;
// An action carries at most one person's week of busy blocks and some votes.
const MAX_ACTION_BYTES = 256 * 1024;

function freshInvite(now = new Date()) {
  return { code: newInviteCode(), revoked: false, createdAt: now.toISOString() };
}

/** A new workspace starts empty; the default slug keeps the sample crew. */
function seedFor(slug) {
  if (slug === DEMO_SLUG) return normalizeWorkspaceState(createDemoState());
  return normalizeWorkspaceState({ name: placeholderName(slug), invite: freshInvite() });
}

async function readBody(request, limit = MAX_BODY_BYTES) {
  if (request.body !== undefined && request.body !== null && request.body !== "") {
    if (typeof request.body === "string") {
      if (request.body.length > limit) throw new Error("too-large");
      return JSON.parse(request.body);
    }
    if (JSON.stringify(request.body).length > limit) throw new Error("too-large");
    return request.body;
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > limit) throw new Error("too-large");
    chunks.push(chunk);
  }
  if (!size) return {};
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

function bodyError(response, error) {
  const tooLarge = error instanceof Error && error.message === "too-large";
  return send(response, tooLarge ? 413 : 400, { error: tooLarge ? "Workspace is too large" : "Invalid JSON body" });
}

function header(request, name) {
  const value = request.headers?.[name] ?? request.headers?.[name.toLowerCase()];
  return typeof value === "string" ? value.trim() : "";
}

/** Owners manage the link and guests. A group nobody owns yet lets any signed-in member. */
function canManage(state, userId) {
  if (!userId) return false;
  if (state.ownerId) return state.ownerId === userId;
  return state.members.some((member) => member.userId === userId);
}

/** Owners and organizers manage plans and polls; everyone else votes and suggests. */
export function canOrganize(state, userId) {
  if (!userId) return false;
  if (canManage(state, userId)) return true;
  return state.members.some((member) => member.userId === userId && member.role === "organizer");
}

function canClaimManager(state, memberId) {
  return Boolean(memberId && !state.ownerId && !state.members.some((member) => member.userId) &&
    state.orphanedAt && Date.parse(state.guests?.[memberId]?.joinedAt) < Date.parse(state.orphanedAt));
}

/**
 * Who may open a locked group (a 1-on-1 is always locked): its owner, its
 * signed-in members, and someone a pending invite is addressed to by email.
 * Anyone else gets nothing about the group, not even who is in it.
 */
export function mayOpenLocked(state, account) {
  if (!account?.id) return false;
  if (state.ownerId === account.id) return true;
  return state.members.some(
    (member) => member.userId === account.id || (member.pending && !member.userId && account.email && normalizeEmail(member.email) === account.email)
  );
}

async function lockedOut(url, key, request, stored, userId) {
  if (stored.ownerId === userId || stored.members.some((member) => member.userId === userId)) return false;
  return !mayOpenLocked(stored, await accountFromToken(url, key, bearer(request)));
}

const LOCKED_ANSWER = { error: "This group is only open to its members.", locked: true, member: false };

/* ---------------------------------------------------------------- guests */

/** The first thing a guest's browser asks: may I join, or who am I here? */
async function guestRead(response, { url, key, slug, invite, token, signedIn = false }) {
  const { row, error } = await loadRow(url, key, slug);
  if (error) return send(response, 502, { error: "Unable to load workspace", detail: error });
  const stored = row ? normalizeWorkspaceState(row.state) : null;
  // A wrong code, a group that doesn't exist and a link that was turned off all look the same.
  if (!stored || !inviteIsLive(stored, invite)) {
    return send(response, 403, { error: "This invite link doesn't work any more. Ask for a new one, or sign in.", inviteRevoked: true, signIn: true });
  }
  if (stored.settings.locked) {
    return send(response, 403, { error: "This group only lets signed-in members in.", locked: true, signIn: true });
  }
  const memberId = await guestForToken(stored, token);
  if (!memberId) {
    await countMetric("invites_opened");
    const join = { name: stored.name, people: stored.members.length, full: stored.members.length >= LIMITS.members, ...(signedIn ? { memberOffer: true } : {}) };
    return send(response, 200, { slug, join, persisted: true });
  }
  return send(response, 200, { slug, guest: { memberId }, managerless: canClaimManager(stored, memberId), state: guestView(stored), rev: row.updated_at, persisted: true });
}

async function guestAction(response, body, { url, key, slug }) {
  const { action, invite, token } = body;
  if (!isGuestToken(token)) return send(response, 400, { error: "Missing guest token." });
  const hash = await hashToken(token);
  let joinedId = null;
  let guestVotes = 0;

  const outcome = await updateRow(url, key, slug, async (stored) => {
    if (!inviteIsLive(stored, invite)) return { status: 403, body: { error: "This invite link doesn't work any more.", inviteRevoked: true, signIn: true } };
    if (stored.settings.locked) return { status: 403, body: { error: "This group only lets signed-in members in.", locked: true, signIn: true } };
    const existing = await guestForToken(stored, token);
    const reply = (state, rev) => ({ slug, guest: { memberId: joinedId || existing }, managerless: canClaimManager(state, joinedId || existing), state: guestView(state), rev, persisted: true });

    if (action === "guest-join") {
      if (existing) return { state: null, reply };
      const name = typeof body.name === "string" ? body.name.replace(/\s+/g, " ").trim() : "";
      if (!name) return { status: 400, body: { error: "Add your name to join." } };
      if (name.length > GUEST_LIMITS.name) return { status: 400, body: { error: "That name is too long." } };
      if (stored.members.length >= LIMITS.members) return { status: 409, body: { error: "This group is full." } };
      const joins = countWrite(stored.invite.joins, Date.now(), { limit: GUEST_LIMITS.joins, windowMs: GUEST_LIMITS.joinWindowMs });
      if (!joins) return { status: 429, body: { error: "Lots of people just joined. Try again in a little while." } };
      const added = addGuest({ ...stored, invite: { ...stored.invite, joins } }, { name, hash, id: body.memberId });
      joinedId = added.memberId;
      return { state: added.state, reply };
    }

    // guest-update
    if (!existing) return { status: 403, body: { error: "You're not in this group any more.", guestUnknown: true } };
    const counter = countWrite(stored.guests?.[existing], Date.now());
    if (!counter) return { status: 429, body: { error: "That's a lot of changes at once. Wait a minute, then try again." } };
    const applied = applyGuestUpdate(stored, existing, body, new Date());
    if (!applied) return { status: 403, body: { error: "You're not in this group any more.", guestUnknown: true } };
    guestVotes = applied.votes;
    const next = normalizeWorkspaceState({ ...applied.state, guests: { ...applied.state.guests, [existing]: { ...stored.guests[existing], ...counter, lastActiveAt: new Date().toISOString() } } });
    return { state: next, reply };
  });
  if (outcome.status === 200 && guestVotes) await countMetric("guest_votes", guestVotes);
  return send(response, outcome.status === 200 && action === "guest-join" && joinedId ? 201 : outcome.status, outcome.body);
}

/**
 * A signed-in person joins as themselves. The invite code must be live. A
 * locked group admits only the people lockedOut() lets in (members and pending
 * invites), so a browser can never add itself to one. A new member is counted
 * against the same hourly join limit as guests, and the group's size limit applies.
 */
async function memberJoin(request, response, body, { url, key, slug }) {
  const account = await accountFromToken(url, key, bearer(request));
  if (!account) return send(response, 401, { error: "Sign in to join as yourself.", signIn: true });
  const name = typeof body.name === "string" ? body.name.replace(/\s+/g, " ").trim() : "";
  if (!name) return send(response, 400, { error: "Add your name to join." });
  if (name.length > GUEST_LIMITS.name) return send(response, 400, { error: "That name is too long." });
  let created = false;
  const outcome = await updateRow(url, key, slug, async (stored) => {
    if (!inviteIsLive(stored, body.invite)) return { status: 403, body: { error: "This invite link doesn't work any more.", inviteRevoked: true, signIn: true } };
    if (stored.settings.locked && !mayOpenLocked(stored, account)) return { status: 403, body: { ...LOCKED_ANSWER, error: "This group only lets signed-in members in.", signIn: true } };
    const plan = resolveMembership({ members: stored.members, localMemberId: null, user: account });
    if (plan.action === "reuse") {
      return { state: null, reply: (state, rev) => ({ slug, member: { id: plan.id }, state: memberView(state), rev, persisted: true }) };
    }
    let base = stored;
    if (plan.action === "create") {
      if (stored.members.length >= LIMITS.members) return { status: 409, body: { error: "This group is full." } };
      const joins = countWrite(stored.invite.joins, Date.now(), { limit: GUEST_LIMITS.joins, windowMs: GUEST_LIMITS.joinWindowMs });
      if (!joins) return { status: 429, body: { error: "Lots of people just joined. Try again in a little while." } };
      base = { ...stored, invite: { ...stored.invite, joins } };
      created = true;
    }
    const added = joinAsAccount(base, { user: account, name, createId: () => createId("member") });
    return { state: added.state, reply: (state, rev) => ({ slug, member: { id: added.memberId }, state: memberView(state), rev, persisted: true }) };
  });
  return send(response, outcome.status === 200 && created ? 201 : outcome.status, outcome.body);
}

async function ownerAction(request, response, body, { url, key, slug }) {
  const userId = await userFromToken(url, key, bearer(request));
  if (!userId) return send(response, 401, { error: "Sign in first.", signIn: true });
  const outcome = await updateRow(url, key, slug, async (stored) => {
    if (!canManage(stored, userId)) return { status: 403, body: { error: "Only the group's owner can do that." } };
    const reply = (state, rev) => ({ slug, state: memberView(state), rev, persisted: true });
    if (body.action === "invite-revoke") {
      if (!stored.invite || stored.invite.revoked) return { state: null, reply };
      return { state: normalizeWorkspaceState({ ...stored, invite: { ...stored.invite, revoked: true }, activity: [{ message: "Invite link turned off", at: new Date().toISOString() }, ...stored.activity] }), reply };
    }
    if (body.action === "invite-renew") {
      return { state: normalizeWorkspaceState({ ...stored, invite: freshInvite(), activity: [{ message: "New invite link made", at: new Date().toISOString() }, ...stored.activity] }), reply };
    }
    // guest-remove
    const leavingId = String(body.memberId || "");
    const next = removeGuest(stored, leavingId);
    if (!next) return { status: 404, body: { error: "That guest isn't in this group." } };
    // Their votes go with them; the plans that had them say so (see lib/hangout-history.js).
    const leaving = stored.members.find((entry) => entry.id === leavingId);
    const plans = markDepartures(stored.plans, next.plans, leaving ? [{ id: leaving.id, name: leaving.name }] : []);
    return { state: normalizeWorkspaceState({ ...next, plans }), reply };
  });
  return send(response, outcome.status, outcome.body);
}

async function claimManager(request, response, body, { url, key, slug }) {
  const account = await accountFromToken(url, key, bearer(request));
  if (!account) return send(response, 401, { error: "Sign in to manage this group." });
  const outcome = await updateRow(url, key, slug, async (stored) => {
    if (stored.ownerId || stored.members.some((member) => member.userId)) {
      return { status: 409, body: { error: "This group already has a manager." } };
    }
    if (stored.settings.locked || !inviteIsLive(stored, body.invite)) {
      return { status: 403, body: { error: "This invite cannot manage the group." } };
    }
    const memberId = await guestForToken(stored, body.token);
    if (!memberId) return { status: 403, body: { error: "Join this group as a guest first." } };
    if (!canClaimManager(stored, memberId)) {
      return { status: 403, body: { error: "Only a guest who joined before the group lost its manager can claim it." } };
    }
    const draft = structuredClone(stored);
    const member = draft.members.find((person) => person.id === memberId);
    member.userId = account.id;
    if (account.email) member.email = account.email;
    member.updatedAt = new Date().toISOString();
    delete draft.guests[memberId];
    draft.ownerId = account.id;
    delete draft.orphanedAt;
    return { state: normalizeWorkspaceState(draft), reply: (state, rev) => ({ slug, state: memberView(state), rev, persisted: true }) };
  });
  return send(response, outcome.status, outcome.body);
}

async function handleAction(request, response, settings, slug) {
  let body;
  try {
    body = await readBody(request, MAX_ACTION_BYTES);
  } catch (error) {
    return bodyError(response, error);
  }
  if (!body || typeof body !== "object") return send(response, 400, { error: "Invalid JSON body" });
  if (slug === DEMO_SLUG) return send(response, 400, { error: "The demo group has no invite link." });
  const context = { ...settings, slug };
  if (body.action === "guest-join" || body.action === "guest-update") return guestAction(response, body, context);
  if (body.action === "member-join") return memberJoin(request, response, body, context);
  if (body.action === "manager-claim") return claimManager(request, response, body, context);
  if (["invite-revoke", "invite-renew", "guest-remove"].includes(body.action)) return ownerAction(request, response, body, context);
  return send(response, 400, { error: "Unknown action." });
}

/* ------------------------------------------------------------- handler */

async function handle(request, response) {
  const slug = slugify(request.query?.slug);
  const settings = config();
  const allow = "GET, PUT, POST, OPTIONS";

  if (request.method === "OPTIONS") {
    response.setHeader("Allow", allow);
    return send(response, 204, {});
  }

  if (!["GET", "PUT", "POST"].includes(request.method)) {
    response.setHeader("Allow", allow);
    return send(response, 405, { error: "Method not allowed" });
  }

  // No database configured, or the shared demo group: echo the caller's own
  // state back so the app keeps working on this device, and say plainly that
  // nothing was stored. The demo is never read from or written to the
  // database, so nobody's real data can end up in it for others to see.
  if (!settings || slug === DEMO_SLUG) {
    if (request.method === "POST") return send(response, slug === DEMO_SLUG ? 400 : 503, { error: slug === DEMO_SLUG ? "The demo group has no invite link." : "Invite links need the database to be set up." });
    let state = seedFor(slug);
    if (request.method === "PUT") {
      try {
        const payload = await readBody(request);
        state = normalizeWorkspaceState(payload?.state ?? payload);
      } catch (error) {
        return bodyError(response, error);
      }
      if (stateTooLarge(state)) return send(response, 413, { error: "Workspace is too large" });
    }
    // Nothing is stored, so there is no invite link to hand out either.
    const { invite: _unused, ...demoState } = memberView(state);
    return send(response, 200, {
      slug,
      state: demoState,
      rev: null,
      persisted: false,
      reason: settings ? "This is the demo group: nothing here is saved. Make your own group to share it." : "Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY to share this workspace.",
    });
  }

  const { url, key } = settings;

  if (request.method === "POST") return handleAction(request, response, settings, slug);

  // Groups require an account or the invite link; checked before anything is read or written.
  let authenticatedUser;
  if (slug !== DEMO_SLUG) {
    authenticatedUser = await userFromToken(url, key, bearer(request));
    if (!authenticatedUser) {
      const invite = header(request, "x-waddle-invite");
      if (invite && request.method === "GET") return guestRead(response, { url, key, slug, invite, token: header(request, "x-waddle-guest"), signedIn: false });
      return send(response, 401, { error: "Sign in to open this group.", signIn: true });
    }
  }

  if (request.method === "GET") {
    const { row, error } = await loadRow(url, key, slug);
    if (error) return send(response, 502, { error: "Unable to load workspace", detail: error });
    if (row) {
      const stored = normalizeWorkspaceState(row.state);
      if (slug !== DEMO_SLUG && (await lockedOut(url, key, request, stored, authenticatedUser))) {
        const invite = header(request, "x-waddle-invite");
        if (!stored.settings.locked && inviteIsLive(stored, invite)) {
          return guestRead(response, { url, key, slug, invite, token: header(request, "x-waddle-guest"), signedIn: true });
        }
        return send(response, 403, LOCKED_ANSWER);
      }
      // Groups made before invite links get one the first time a member opens them.
      if (!stored.invite && slug !== DEMO_SLUG) {
        const saved = await saveIfUnchanged(url, key, slug, row.updated_at, normalizeWorkspaceState({ ...stored, invite: freshInvite() }));
        if (saved.row) return send(response, 200, { slug, state: memberView(normalizeWorkspaceState(saved.row.state)), rev: saved.row.updated_at, persisted: true });
      }
      return send(response, 200, { slug, state: memberView(stored), rev: row.updated_at, persisted: true });
    }
    // First visit to a slug creates it, so an invite link works immediately.
    const seeded = normalizeWorkspaceState({ ...seedFor(slug), ...(authenticatedUser ? { ownerId: authenticatedUser } : {}) });
    const created = await insertRow(url, key, slug, seeded);
    if (created.error) return send(response, 502, { error: "Unable to create workspace", detail: created.error });
    return send(response, 201, {
      slug,
      state: memberView(normalizeWorkspaceState(created.row?.state || seeded)),
      rev: created.row?.updated_at || null,
      persisted: true,
    });
  }

  let payload;
  try {
    payload = await readBody(request);
  } catch (error) {
    return bodyError(response, error);
  }

  const incoming = normalizeWorkspaceState(payload?.state ?? payload);
  // An older page that doesn't send a Someday list keeps the stored one (lib/someday.js).
  const sentSomeday = Object.prototype.hasOwnProperty.call(payload?.state ?? payload ?? {}, "someday");
  if (stateTooLarge(incoming)) return send(response, 413, { error: "Workspace is too large" });

  const current = await loadRow(url, key, slug);
  if (current.error) return send(response, 502, { error: "Unable to load workspace", detail: current.error });

  if (!current.row) {
    // The invite link is the server's to make, never the browser's.
    const fresh = normalizeWorkspaceState({ ...incoming, ...(authenticatedUser ? { ownerId: authenticatedUser } : {}), hangouts: [], stamps: [], invite: slug === DEMO_SLUG ? null : freshInvite(), guests: null });
    const created = await insertRow(url, key, slug, fresh);
    if (created.error) return send(response, 502, { error: "Unable to create workspace", detail: created.error });
    return send(response, 201, { slug, state: memberView(normalizeWorkspaceState(created.row?.state || fresh)), rev: created.row?.updated_at || null, persisted: true });
  }

  const stored = normalizeWorkspaceState(current.row.state);

  // Every persisted group accepts full-document writes only from a member.
  // An invite link gives a guest the limited action endpoint, never PUT.
  if (slug !== DEMO_SLUG) {
    if (authenticatedUser === undefined) authenticatedUser = await userFromToken(url, key, bearer(request));
    const userId = authenticatedUser;
    const allowed = userId && (await mayOpenLocked(stored, await accountFromToken(url, key, bearer(request))));
    if (!allowed) return send(response, 403, { ...LOCKED_ANSWER, error: "This workspace is locked to its signed-in members." });
    if (incoming.members.some((member) => (stored.removedMemberIds || []).includes(member.id))) {
      return send(response, 409, { error: "A former member cannot be restored from an old copy of this group. Reload and try again." });
    }
  }

  const rev = payload?.rev;
  if (rev && current.row.updated_at && rev !== current.row.updated_at) {
    return send(response, 409, {
      error: "Workspace changed since it was loaded",
      slug,
      state: memberView(stored),
      rev: current.row.updated_at,
      persisted: true,
    });
  }

  // A member may leave on their own; removing anyone else needs the group's
  // manager. If that manager leaves, hand controls to an existing signed-in
  // member before saving. A group cannot be left with a stale manager id.
  let successorId = null;
  let departedIds = [];
  let departedMembers = [];
  if (slug !== DEMO_SLUG) {
    const remaining = new Set(incoming.members.map((member) => member.id));
    const removed = stored.members.filter((member) => !remaining.has(member.id));
    departedIds = removed.map((member) => member.id);
    departedMembers = removed.map((member) => ({ id: member.id, name: member.name }));
    if (removed.some((member) => member.userId !== authenticatedUser && !canManage(stored, authenticatedUser))) {
      return send(response, 403, { error: "Only a group manager can remove another member." });
    }
    // Roles are the owner's call: a member can't make anyone an organizer, or undo one.
    const roleChanged = incoming.members.some((member) => {
      const before = stored.members.find((entry) => entry.id === member.id);
      return (before?.role ?? null) !== (member.role ?? null);
    });
    if (roleChanged && !canManage(stored, authenticatedUser)) {
      return send(response, 403, { error: "Only the group's owner can change roles." });
    }
    if (removed.some((member) => member.userId === stored.ownerId)) {
      const successor = stored.members.find((member) => member.userId && member.userId !== stored.ownerId && remaining.has(member.id));
      if (!successor) return send(response, 409, { error: "Add another signed-in member before the last manager leaves." });
      successorId = successor.userId;
    }
  }

  // A full workspace save cannot appoint a manager. Only succession on a
  // verified departure changes this technical field.
  if (stored.ownerId) incoming.ownerId = successorId || stored.ownerId;
  else if (incoming.members.some((member) => member.userId === authenticatedUser)) incoming.ownerId = authenticatedUser;
  else delete incoming.ownerId;
  incoming.removedMemberIds = stored.removedMemberIds || [];
  // A plan says who left its votes behind; written here from the stored group, never taken from the save.
  if (Array.isArray(incoming.plans)) incoming.plans = markDepartures(stored.plans, incoming.plans, departedMembers);
  // Everyone who has left keeps their share on the bills (lib/split.js); recorded here, from the stored group.
  const formerMemberIds = [...new Set([...(stored.formerMemberIds || []), ...departedIds])];
  if (formerMemberIds.length) incoming.formerMemberIds = formerMemberIds;
  else delete incoming.formerMemberIds;
  if (stored.orphanedAt) incoming.orphanedAt = stored.orphanedAt;
  else delete incoming.orphanedAt;

  // An organization stays busy/free only unless its owner changes the type.
  if (stored.kind === "organization" && incoming.kind !== "organization") {
    if (authenticatedUser === undefined) authenticatedUser = await userFromToken(url, key, bearer(request));
    if (!stored.ownerId || authenticatedUser !== stored.ownerId) incoming.kind = "organization";
  }

  // Who proposed a plan and who picked its time come from the caller's own
  // account, not from what the browser says, and the nudge time is the
  // server's (see api/notify.js). Comments: everyone else's stay as stored;
  // the caller can only add or delete their own, and the server stamps the time.
  // Each plan is matched with its stored copy by id. An older browser that
  // still sends one `plan` changes only that plan and keeps the others.
  incoming.plans = incomingPlans(stored, incoming, payload?.state ?? payload);
  // Checked even when the save holds no plans: an empty list must not wipe someone else's plans.
  if (authenticatedUser === undefined) authenticatedUser = await userFromToken(url, key, bearer(request));
  // A save that leaves out the plans list altogether doesn't change plans; only a list that is sent is checked.
  const rawPlans = payload?.state ?? payload;
  const sentPlans = Array.isArray(rawPlans?.plans) || (rawPlans && "plan" in rawPlans) ? incoming.plans : stored.plans || [];
  if (planEditDenied(stored, sentPlans, authenticatedUser)) {
    return send(response, 403, { error: "Only the person who made this plan, or a group manager, can change or remove it." });
  }
  if (incoming.plans.length) {
    const caller = authenticatedUser ? stored.members.find((member) => member.userId === authenticatedUser) || incoming.members.find((member) => member.userId === authenticatedUser) : null;
    for (const plan of incoming.plans) {
      const before = storedPlan(stored, plan.id);
      Object.assign(plan, planAuthorship(stored, incoming, authenticatedUser, plan));
      plan.comments = mergeMemberComments(before, plan, caller?.id || null);
      plan.rsvp = mergeMemberRsvp(before, plan, caller?.id || null);
      plan.places = mergeMemberPlaces(before, plan, caller?.id || null);
      // The bill (lib/split.js): a save can change the amounts, but each person's "paid up" flag is their own.
      // A plan sent without a bill (an older page) keeps the stored one.
      plan.bill = Object.prototype.hasOwnProperty.call(plan, "bill") ? mergeMemberBill(before?.bill, plan.bill, caller?.id || null) : before?.bill;
    }
  }
  delete incoming.plan;

  if (!sentSomeday) {
    if (stored.someday) incoming.someday = stored.someday;
    else delete incoming.someday;
  } else if (Array.isArray(incoming.someday)) {
    // Only an organizer or the owner can change an item's organizer (lib/someday.js).
    const organizing = canOrganize(stored, authenticatedUser);
    incoming.someday = mergeSomedayOrganizers(stored.someday, incoming.someday, organizing);
    // Suggested changes: members add their own; organizers and the owner decide them (lib/someday.js).
    const callerId = stored.members.find((member) => member.userId === authenticatedUser)?.id || null;
    incoming.someday = mergeSomedayProposals(stored.someday, incoming.someday, organizing, callerId);
  }

  // Together: a member's save changes only their own passport memories; everyone
  // else's stay as stored (see lib/together.js). An older page without a memories
  // list leaves them all alone.
  if (Array.isArray(incoming.memories) || stored.memories) {
    if (authenticatedUser === undefined) authenticatedUser = await userFromToken(url, key, bearer(request));
    const caller = authenticatedUser ? stored.members.find((member) => member.userId === authenticatedUser) || incoming.members.find((member) => member.userId === authenticatedUser) : null;
    incoming.memories = mergeMemberMemories(stored.memories, incoming.memories, caller?.id || null);
  }

  // The invite link and the guests' token hashes are the server's: a member's
  // save can never change or drop them (normalizing prunes removed guests).
  let hangouts = stored.hangouts;
  for (const id of new Set([...(stored.plans || []).map((plan) => plan.id), ...incoming.plans.map((plan) => plan.id)])) {
    hangouts = recordHangouts(hangouts, storedPlan(stored, id), incoming.plans.find((plan) => plan.id === id) || null, stored.members);
  }
  // Earned passport stamps are kept from the stored group only (a save can't add or drop one).
  const stamps = mergeStamps(stored.stamps, stored.plans || []);
  const next = normalizeWorkspaceState({ ...incoming, hangouts, stamps, invite: stored.invite || null, guests: stored.guests || null });

  const saved = await saveIfUnchanged(url, key, slug, rev ? rev : null, next);
  if (saved.error) return send(response, 502, { error: "Unable to save workspace", detail: saved.error });
  if (!saved.row) {
    // The rev filter matched nothing, so somebody else saved in between.
    const latest = await loadRow(url, key, slug);
    return send(response, 409, {
      error: "Workspace changed since it was loaded",
      slug,
      state: memberView(normalizeWorkspaceState(latest.row?.state || stored)),
      rev: latest.row?.updated_at || null,
      persisted: true,
    });
  }
  for (const plan of next.plans) {
    const before = storedPlan(stored, plan.id);
    if (!before) await countMetric("plans_created");
    if (plan.chosen && plan.chosen !== before?.chosen) await countMetric("plans_confirmed");
  }
  return send(response, 200, { slug, state: memberView(normalizeWorkspaceState(saved.row.state)), rev: saved.row.updated_at, persisted: true });
}

const storedPlan = (stored, id) => (id && (stored.plans || []).find((plan) => plan.id === id)) || null;

/**
 * The plans a member's save carries. A browser from before several plans
 * sends `plan` only: that one plan is replaced (or added), and a `plan: null`
 * from it removes nothing, so an old page can't wipe the group's other plans.
 */
export function incomingPlans(stored, incoming, raw = incoming) {
  if (!raw || Array.isArray(raw.plans) || !("plan" in raw)) return incoming.plans || [];
  const plans = [...(stored.plans || [])];
  const one = (incoming.plans || [])[0];
  if (!one) return plans;
  const at = plans.findIndex((plan) => plan.id === one.id);
  if (at >= 0) plans[at] = one;
  else plans.push(one);
  return plans;
}

/** The fields of a plan that everyone shares. Only its maker or a group manager may change them or remove the plan. */
export const PLAN_SHARED_FIELDS = ["activity", "location", "audience", "timing", "chosen", "chosenEnd", "decideBy", "quorum", "cadence", "repeat"];

/**
 * True when a save would change a plan's shared fields, or drop the plan, for someone who
 * is neither its maker nor a group manager. Member-level fields (votes, RSVPs, comments,
 * places, bill) are left out on purpose, so any member can still answer.
 */
export function planEditDenied(stored, plans, userId) {
  if (!userId || canOrganize(stored, userId)) return false;
  const caller = stored.members.find((member) => member.userId === userId);
  if (!caller) return true;
  const kept = new Map((plans || []).map((plan) => [plan.id, plan]));
  return (stored.plans || []).some((before) => {
    if (before.createdBy === caller.id) return false;
    const after = kept.get(before.id);
    if (!after) return true;
    // Any member may pick a time that isn't picked yet (chosenBy records who); moving a picked time is the maker's or a manager's.
    const keys = before.chosen ? PLAN_SHARED_FIELDS : PLAN_SHARED_FIELDS.filter((key) => key !== "chosen" && key !== "chosenEnd");
    // A shared field that is left out of the save counts as a change too.
    return keys.some((key) => JSON.stringify(before[key] ?? null) !== JSON.stringify(after[key] ?? null));
  });
}

/** createdBy/createdAt/chosenBy/nudgedAt for a plan being saved by `userId`. */
export function planAuthorship(stored, incoming, userId, plan = incoming.plans?.[0] || incoming.plan) {
  const before = storedPlan(stored, plan.id);
  const caller = userId ? stored.members.find((member) => member.userId === userId) || incoming.members.find((member) => member.userId === userId) : null;
  const fields = {};
  if (before) {
    fields.createdBy = before.createdBy;
    fields.createdAt = before.createdAt;
    fields.nudgedAt = before.nudgedAt;
  } else {
    fields.createdBy = caller?.id || plan.createdBy;
    fields.createdAt = new Date().toISOString();
    fields.nudgedAt = undefined;
  }
  if (plan.chosen && plan.chosen !== before?.chosen) fields.chosenBy = caller?.id || plan.chosenBy;
  else fields.chosenBy = plan.chosen ? before?.chosenBy : undefined;
  return fields;
}

/**
 * A throw here would surface as Vercel's opaque FUNCTION_INVOCATION_FAILED,
 * so failures (an unreachable or mistyped database URL, a non-JSON reply)
 * come back as a JSON 502 instead. Only the error's type is returned; the
 * full error goes to the function logs.
 */
export default async function handler(request, response) {
  try {
    return await handle(request, response);
  } catch (error) {
    console.error("workspace handler failed:", error);
    if (response.headersSent) return undefined;
    return send(response, 502, {
      error: "The database could not be reached. Check the Supabase URL and key on the host.",
      detail: error?.name || "Error",
    });
  }
}
