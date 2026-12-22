// Push notifications for moments in a group, sent by a signed-in member's
// browser right after they happen:
//
//   POST /api/notify { slug, planId, kind: "plan-proposed" }  the caller proposed the plan
//   POST /api/notify { slug, planId, kind: "time-chosen" }    a time was picked
//   POST /api/notify { slug, planId, kind: "nudge" }          the proposer nudges people who haven't voted
//   POST /api/notify { kind: "friend-request", email | phone } (signed in) the caller just sent a friend request
//   POST /api/notify { kind: "rsvp", token, answer }          one-tap answer from a notification ("yes" | "no")
//
// `planId` names which of the group's plans; without it (an older page) the
// group's first plan is meant.
//
// The server checks each claim against the saved group (the caller must be a
// member; for a proposal or a nudge, the plan's proposer) and sends each moment
// once (notification_log). A nudge can be sent once per 12 hours per plan: the
// time is saved on the plan, and the group's activity says it happened, so
// guests and people without notifications see it in the bell too.
// Recipients are members with an account and notifications on; the message
// holds the plan's title and time, never places or anyone's calendar.
//
// One-tap answers (lib/rsvp-links.js): a "time chosen" push carries a link per
// recipient, stored only as a hash in push_rsvp_tokens. The link works once,
// for that one person, for 12 hours, and needs no sign-in. A signed-in caller
// whose account isn't the link's person is refused. If the table or its
// setup isn't in place, the push goes out without buttons and nothing else changes.
// A friend-request push goes to the recipient only, if they turned push on.

import { normalizeWorkspaceState, slugify } from "../lib/planner.js";
import { findPlan, nextOccurrence, rsvpAnswers } from "../lib/hangout.js";
import { recordHangouts } from "../lib/hangout-history.js";
import { NUDGE_COOLDOWN_MS, hasVotedOnTime, membersWithoutVote } from "../lib/notifications.js";
import { normalizeEmail } from "../lib/membership.js";
import { normalizePhone } from "../lib/phone.js";
import { RSVP_ANSWERS_FROM_LINK, RSVP_LINK_MESSAGES, RSVP_LINK_PATTERN, createRsvpLink, hashRsvpToken, rsvpLinkDecision, rsvpLinkFromRow } from "../lib/rsvp-links.js";
import { accountFromToken, bearer, config, jsonBody, restHeaders, send } from "./_supabase.js";
import { loadRow, updateRow } from "./_store.js";
import { claimOnce, notifyUsers, pushConfig, sendPush, subscriptionsFor, whenText } from "./_push.js";
import { memberView } from "../lib/guests.js";

const first = (member) => String(member?.name || "Someone").split(" ")[0];
const accountsOf = (members, except) => members.filter((member) => member.userId && member.userId !== except).map((member) => member.userId);
const RSVP_ACTIONS = [
  { action: "going", title: "Going" },
  { action: "cant", title: "Can't make it" },
];

/**
 * One single-use link per recipient for this occurrence. Returns a Map from
 * account id to the token to send. Empty when the table isn't set up, so the
 * push just has no buttons.
 */
async function mintRsvpLinks(settings, { slug, plan, occurrence, members }) {
  const tokens = new Map();
  if (!plan.id || !occurrence || !members.length) return tokens;
  const rows = [];
  for (const member of members) {
    const link = await createRsvpLink();
    tokens.set(member.userId, link.token);
    rows.push({
      token_hash: link.tokenHash,
      user_id: member.userId,
      slug,
      plan_id: plan.id,
      member_id: member.id,
      occurrence_at: occurrence.start.toISOString(),
      expires_at: link.expiresAt,
    });
  }
  const result = await fetch(`${settings.url}/rest/v1/push_rsvp_tokens`, {
    method: "POST",
    headers: restHeaders(settings.key, { Prefer: "return=minimal" }),
    body: JSON.stringify(rows),
  }).catch(() => null);
  return result?.ok ? tokens : new Map();
}

/** Answers from a notification's own buttons. The link is the credential; see lib/rsvp-links.js. */
async function answerFromLink(settings, request, body, response) {
  const answer = body?.answer;
  const token = typeof body?.token === "string" ? body.token.trim() : "";
  if (!RSVP_ANSWERS_FROM_LINK.includes(answer) || !RSVP_LINK_PATTERN.test(token)) {
    return send(response, 400, { error: RSVP_LINK_MESSAGES.missing });
  }
  const signedIn = bearer(request) ? await accountFromToken(settings.url, settings.key, bearer(request)) : null;
  const hash = await hashRsvpToken(token);
  const lookup = await fetch(`${settings.url}/rest/v1/push_rsvp_tokens?${new URLSearchParams({ select: "*", token_hash: `eq.${hash}` })}`, { headers: restHeaders(settings.key) });
  if (!lookup.ok) return send(response, 503, { error: "Answering from a notification isn't available yet. Open Waddle to answer." });
  const rows = await lookup.json();
  const link = rsvpLinkFromRow(Array.isArray(rows) ? rows[0] : null);
  const now = new Date();
  const decision = rsvpLinkDecision({ link, callerId: signedIn?.id || null, now });
  if (decision !== "ok") {
    const status = { missing: 400, "other-person": 403, used: 410, expired: 410 }[decision] || 400;
    return send(response, status, { error: RSVP_LINK_MESSAGES[decision], decision });
  }

  // Claim the link before saving, so two taps can't both answer.
  const claim = await fetch(`${settings.url}/rest/v1/push_rsvp_tokens?${new URLSearchParams({ token_hash: `eq.${hash}`, used_at: "is.null" })}`, {
    method: "PATCH",
    headers: restHeaders(settings.key, { Prefer: "return=representation" }),
    body: JSON.stringify({ used_at: now.toISOString() }),
  });
  if (!claim.ok) return send(response, 503, { error: "Answering from a notification isn't available yet. Open Waddle to answer." });
  const claimed = await claim.json();
  if (!Array.isArray(claimed) || !claimed.length) return send(response, 410, { error: RSVP_LINK_MESSAGES.used, decision: "used" });

  // The same write the group view makes: this member's answer for this occurrence only.
  const outcome = await updateRow(settings.url, settings.key, link.slug, (stored) => {
    const plan = stored.plans.find((entry) => entry.id === link.planId);
    if (!plan) return { status: 409, body: { error: "That plan is gone." } };
    const occurrence = nextOccurrence(plan, now);
    if (!occurrence || occurrence.start.toISOString() !== new Date(link.occurrenceAt).toISOString()) {
      return { status: 409, body: { error: "That time has moved on. Open Waddle to answer." } };
    }
    const member = stored.members.find((entry) => entry.id === link.memberId && entry.userId === link.userId);
    if (!member) return { status: 403, body: { error: "You're no longer in this group." } };
    const nextPlan = { ...plan, rsvp: { at: occurrence.start.toISOString(), answers: { ...rsvpAnswers(plan, occurrence), [member.id]: answer } } };
    const next = normalizeWorkspaceState({
      ...stored,
      plans: stored.plans.map((entry) => (entry.id === plan.id ? nextPlan : entry)),
      hangouts: recordHangouts(stored.hangouts, plan, nextPlan, stored.members),
    });
    return { state: next, reply: () => ({ ok: true, answer, activity: plan.activity }) };
  });
  // A tap that didn't save (the member left, or the time moved) gives the link back, so it can still be used.
  if (!outcome || outcome.status >= 400) {
    await fetch(`${settings.url}/rest/v1/push_rsvp_tokens?${new URLSearchParams({ token_hash: `eq.${hash}` })}`, {
      method: "PATCH",
      headers: restHeaders(settings.key),
      body: JSON.stringify({ used_at: null }),
    }).catch(() => null);
  }
  return send(response, outcome.status, outcome.body);
}

/** Who a friend request is for, by account id: the recipient id, or the account that matches the address (fails soft to none). */
async function requestRecipient(settings, requestId) {
  const result = await fetch(`${settings.url}/rest/v1/rpc/friend_request_push_target`, {
    method: "POST",
    headers: restHeaders(settings.key),
    body: JSON.stringify({ p_request_id: requestId }),
  }).catch(() => null);
  if (!result?.ok) return null;
  const id = await result.json().catch(() => null);
  return typeof id === "string" && /^[0-9a-f-]{36}$/i.test(id) ? id : null;
}

/** A push to the recipient of the caller's newest pending request. The answer never says whether they got it. */
async function friendRequestPush(settings, account, body, response) {
  const email = normalizeEmail(body?.email);
  const phone = normalizePhone(body?.phone);
  if (!email && !phone) return send(response, 400, { error: "Who was the request for?" });
  const query = new URLSearchParams({ select: "id,recipient_id", requester_id: `eq.${account.id}`, status: "eq.pending", order: "created_at.desc", limit: "1" });
  query.set(email ? "recipient_email" : "recipient_phone", `eq.${email || phone}`);
  const found = await fetch(`${settings.url}/rest/v1/friend_requests?${query}`, { headers: restHeaders(settings.key) }).catch(() => null);
  const rows = found?.ok ? await found.json() : [];
  const row = Array.isArray(rows) ? rows[0] : null;
  if (!row) return send(response, 200, { ok: true });
  const target = row.recipient_id || (await requestRecipient(settings, row.id));
  if (!target || target === account.id) return send(response, 200, { ok: true });
  if (!(await claimOnce(settings, `friend-request:${row.id}`))) return send(response, 200, { ok: true, already: true });
  await notifyUsers(settings, [target], {
    title: "New friend request on Waddle",
    body: "Open Waddle to accept or decline.",
    url: "/",
    tag: "friend-request",
  });
  return send(response, 200, { ok: true });
}

async function handle(request, response) {
  if (request.method !== "POST") {
    response.setHeader("Allow", "POST");
    return send(response, 405, { error: "Method not allowed" });
  }
  const settings = config();
  if (!settings) return send(response, 503, { error: "Notifications need the database to be set up." });
  let body;
  try {
    body = await jsonBody(request, 4 * 1024);
  } catch {
    return send(response, 400, { error: "Invalid JSON body" });
  }
  if (body?.kind === "rsvp") return answerFromLink(settings, request, body, response);
  const account = await accountFromToken(settings.url, settings.key, bearer(request));
  if (!account) return send(response, 401, { error: "Sign in first.", signIn: true });
  if (body?.kind === "friend-request") return friendRequestPush(settings, account, body, response);
  const slug = slugify(body?.slug, "");
  const kind = body?.kind;
  if (!slug || !["plan-proposed", "time-chosen", "nudge"].includes(kind)) return send(response, 400, { error: "Unknown notification." });

  const { row, error } = await loadRow(settings.url, settings.key, slug);
  if (error) return send(response, 502, { error: "Unable to load the group." });
  if (!row) return send(response, 404, { error: "That group doesn't exist." });
  const state = normalizeWorkspaceState(row.state);
  const caller = state.members.find((member) => member.userId === account.id);
  if (!caller) return send(response, 403, { error: "Only members of this group can do that." });
  const planId = typeof body?.planId === "string" ? body.planId.slice(0, 40) : "";
  const plan = planId ? state.plans.find((entry) => entry.id === planId) : findPlan(state.plans, null);
  if (!plan) return send(response, 409, { error: "There's no plan to talk about." });
  const link = `/?w=${encodeURIComponent(slug)}#plan=${encodeURIComponent(plan.id)}`;
  const pushOn = Boolean(pushConfig());

  if (kind === "plan-proposed") {
    if (plan.createdBy !== caller.id) return send(response, 403, { error: "Only whoever proposed the plan can announce it." });
    if (!(await claimOnce(settings, `proposed:${slug}:${plan.id || plan.activity}`))) return send(response, 200, { sent: 0, already: true, push: pushOn });
    const sent = await notifyUsers(settings, accountsOf(state.members, account.id), {
      title: `${first(caller)} proposed a plan`,
      body: `${plan.activity} · vote on a time in ${state.name}`,
      url: link,
      tag: `plan:${slug}:${plan.id}`,
    });
    return send(response, 200, { sent, push: pushOn });
  }

  if (kind === "time-chosen") {
    if (!plan.chosen) return send(response, 409, { error: "No time has been picked yet." });
    if (!(await claimOnce(settings, `chosen:${slug}:${plan.id || plan.activity}:${plan.chosen}`))) return send(response, 200, { sent: 0, already: true, push: pushOn });
    const payload = {
      title: `${plan.activity}: time chosen`,
      body: `${whenText(plan.chosen, plan.timeZone)}. Tap to say if you're in.`,
      url: link,
      tag: `plan:${slug}:${plan.id}`,
    };
    // Only people with a device on the list get a push, so only they get a link.
    const deliveries = [];
    for (const member of state.members.filter((entry) => entry.userId && entry.userId !== account.id)) {
      const subscriptions = await subscriptionsFor(settings, [member.userId]);
      if (subscriptions.length) deliveries.push({ member, subscriptions });
    }
    const occurrence = nextOccurrence(plan, new Date());
    const tokens = await mintRsvpLinks(settings, { slug, plan, occurrence, members: deliveries.map((entry) => entry.member) });
    let sent = 0;
    for (const { member, subscriptions } of deliveries) {
      const token = tokens.get(member.userId);
      sent += await sendPush(settings, subscriptions, token ? { ...payload, actions: RSVP_ACTIONS, rsvpToken: token } : payload);
    }
    return send(response, 200, { sent, push: pushOn });
  }

  // nudge
  if (plan.createdBy !== caller.id) return send(response, 403, { error: "Only whoever proposed the plan can nudge." });
  if (plan.chosen) return send(response, 409, { error: "A time is already picked." });
  let waiting = [];
  const outcome = await updateRow(settings.url, settings.key, slug, async (stored) => {
    const current = stored.plans.find((entry) => entry.id === plan.id);
    if (!current) return { status: 409, body: { error: "The plan changed. Reload and try again." } };
    if (current.nudgedAt && Date.now() - new Date(current.nudgedAt).getTime() < NUDGE_COOLDOWN_MS) {
      return { status: 429, body: { error: "You already nudged in the last 12 hours.", nextAt: new Date(new Date(current.nudgedAt).getTime() + NUDGE_COOLDOWN_MS).toISOString() } };
    }
    waiting = membersWithoutVote(stored, current);
    const now = new Date().toISOString();
    const next = normalizeWorkspaceState({
      ...stored,
      plans: stored.plans.map((entry) => (entry.id === current.id ? { ...entry, nudgedAt: now } : entry)),
      activity: [{ message: `${first(caller)} nudged people who haven't voted on ${current.activity}`, at: now }, ...stored.activity],
    });
    return { state: next, reply: (saved, rev) => ({ state: memberView(saved), rev }) };
  });
  if (outcome.status !== 200) return send(response, outcome.status, outcome.body);
  const sent = await notifyUsers(settings, waiting.filter((member) => !hasVotedOnTime(plan, member.id)).map((member) => member.userId).filter((id) => id && id !== account.id), {
    title: `Vote on a time for ${plan.activity}`,
    body: `${first(caller)} is waiting on your vote in ${state.name}.`,
    url: link,
    tag: `nudge:${slug}:${plan.id}`,
  });
  return send(response, 200, { sent, waiting: waiting.length, push: pushOn, ...outcome.body });
}

export default async function handler(request, response) {
  try {
    return await handle(request, response);
  } catch (error) {
    console.error("notify handler failed:", error);
    if (response.headersSent) return undefined;
    return send(response, 502, { error: "Couldn't send that right now." });
  }
}
