// Scheduled notifications, called by the database's scheduler (Supabase
// pg_cron + pg_net, see supabase/schema.sql) with a shared secret:
//
//   POST /api/cron?job=reminders   every 15 minutes: "Dinner starts in 45 minutes"
//                                  for plans starting within the hour
//                                  and "Time to pick a time" to the organizer of a
//                                  plan whose decide-by day passed with no pick
//                                  (once per plan and day; nothing is picked for them)
//   POST /api/cron?job=weekly      Thursdays: "Who's free this weekend?" to people
//                                  who opted in
//   Authorization: Bearer <CRON_SECRET>
//
// Each reminder goes out once (notification_log). Nothing is sent without
// VAPID keys; the answer then says so.

import { normalizeWorkspaceState } from "../lib/planner.js";
import { nextOccurrence } from "../lib/hangout.js";
import { decisionOverdue } from "../lib/places.js";
import { config, restHeaders, send } from "./_supabase.js";
import { claimOnce, notifyUsers, pushConfig, sendPush, subscriptionsFor, whenText } from "./_push.js";
import { sameSecret } from "../lib/guests.js";
import { BOOKING_RETENTION_DAYS, expireGuestData } from "../lib/data-lifecycle.js";
import { updateRow } from "./_store.js";

const REMINDER_MINUTES = 60;

/** Plans starting within the hour, one entry per plan. */
export function dueReminders(rows, now = new Date()) {
  const due = [];
  for (const row of rows) {
    const state = normalizeWorkspaceState(row.state);
    const userIds = state.members.filter((member) => member.userId).map((member) => member.userId);
    for (const plan of state.plans) {
      const occurrence = nextOccurrence(plan, now);
      if (!occurrence) continue;
      const minutes = Math.round((occurrence.start - now) / 60000);
      if (minutes <= 0 || minutes > REMINDER_MINUTES) continue;
      due.push({ slug: row.slug, state, plan, occurrence, minutes, userIds });
    }
  }
  return due;
}

/**
 * Plans whose decide-by day is over with no time picked, with the account to
 * ask: the member who proposed the plan, else the group's manager. A push
 * only asks them to pick; nothing is ever picked for the group.
 */
export function dueDecisions(rows, now = new Date()) {
  const due = [];
  for (const row of rows) {
    const state = normalizeWorkspaceState(row.state);
    for (const plan of state.plans) {
      if (!decisionOverdue(plan, now)) continue;
      const organizer = state.members.find((member) => member.id === plan.createdBy && member.userId)?.userId || state.ownerId || "";
      if (organizer) due.push({ slug: row.slug, state, plan, userId: organizer });
    }
  }
  return due;
}

/** "2026-W40": one weekly nudge per person per week. */
export function isoWeek(date = new Date()) {
  const day = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const weekday = day.getUTCDay() || 7;
  day.setUTCDate(day.getUTCDate() + 4 - weekday);
  const yearStart = new Date(Date.UTC(day.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((day - yearStart) / 86400000 + 1) / 7);
  return `${day.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

async function reminders(settings, now) {
  const result = await fetch(`${settings.url}/rest/v1/workspaces?${new URLSearchParams({ select: "slug,state", or: "(state->plans->0.not.is.null,state->plan.not.is.null)" })}`, { headers: restHeaders(settings.key) });
  if (!result.ok) return { checked: 0, sent: 0 };
  const rows = await result.json();
  let sent = 0;
  const due = dueReminders(rows, now);
  for (const item of due) {
    if (!item.userIds.length) continue;
    if (!(await claimOnce(settings, `soon:${item.slug}:${item.plan.id || item.plan.activity}:${item.occurrence.start.toISOString()}`))) continue;
    sent += await notifyUsers(settings, item.userIds, {
      title: `${item.plan.activity} starts in ${item.minutes} minutes`,
      body: `${whenText(item.occurrence.start, item.plan.timeZone)} · ${item.state.name}`,
      url: `/?w=${encodeURIComponent(item.slug)}#plan`,
      tag: `soon:${item.slug}`,
    });
  }
  let decide = 0;
  // Without push keys nothing is claimed, so the ask still goes out once keys are set.
  for (const item of pushConfig() ? dueDecisions(rows, now) : []) {
    if (!(await claimOnce(settings, `decide:${item.slug}:${item.plan.id}:${item.plan.decideBy}`))) continue;
    decide += 1;
    sent += await notifyUsers(settings, [item.userId], {
      title: `Time to pick: ${item.plan.activity}`,
      body: `You meant to decide by now. See what people voted for and pick a time. · ${item.state.name}`,
      url: `/?w=${encodeURIComponent(item.slug)}#plan`,
      tag: `decide:${item.slug}:${item.plan.id}`,
    });
  }
  return { checked: rows.length, due: due.length, decide, sent };
}

async function weekly(settings, now) {
  const subscriptions = await subscriptionsFor(settings, [], { weekly: true });
  const byUser = new Map();
  for (const subscription of subscriptions) byUser.set(subscription.user_id, [...(byUser.get(subscription.user_id) || []), subscription]);
  let sent = 0;
  for (const [userId, list] of byUser) {
    if (!(await claimOnce(settings, `weekly:${userId}:${isoWeek(now)}`))) continue;
    sent += await sendPush(settings, list, {
      title: "Who's free this weekend?",
      body: "Mark your weekend so your groups can find a time.",
      url: "/",
      tag: "weekly",
    });
  }
  return { people: byUser.size, sent };
}

/** Daily cleanup of old booking visitor records and inactive guest passes. */
async function retention(settings, now) {
  const cutoff = new Date(now.getTime() - BOOKING_RETENTION_DAYS * 86400000).toISOString();
  const bookingQueries = [
    { end_at: `lt.${cutoff}` },
    { status: "eq.cancelled", cancelled_at: `lt.${cutoff}` },
  ];
  for (const filters of bookingQueries) {
    const result = await fetch(`${settings.url}/rest/v1/bookings?${new URLSearchParams(filters)}`, {
      method: "DELETE", headers: restHeaders(settings.key),
    });
    if (!result.ok) throw new Error("booking retention failed");
  }
  const oldLogs = await fetch(`${settings.url}/rest/v1/notification_log?${new URLSearchParams({ created_at: `lt.${cutoff}` })}`, {
    method: "DELETE", headers: restHeaders(settings.key),
  });
  if (!oldLogs.ok) throw new Error("notification log retention failed");
  // One-tap links past their time (lib/rsvp-links.js). Best effort: before the SQL runs there is no table to clean.
  await fetch(`${settings.url}/rest/v1/push_rsvp_tokens?${new URLSearchParams({ expires_at: `lt.${now.toISOString()}` })}`, {
    method: "DELETE", headers: restHeaders(settings.key),
  }).catch(() => null);
  let after = "";
  let checked = 0;
  let expired = 0;
  for (;;) {
    const query = new URLSearchParams({ select: "slug", "state->guests": "not.is.null", order: "slug.asc", limit: "100" });
    if (after) query.set("slug", `gt.${after}`);
    const response = await fetch(`${settings.url}/rest/v1/workspaces?${query}`, { headers: restHeaders(settings.key) });
    if (!response.ok) throw new Error("guest retention list failed");
    const rows = await response.json();
    if (!Array.isArray(rows)) throw new Error("guest retention list failed");
    for (const row of rows) {
      const outcome = await updateRow(settings.url, settings.key, row.slug, (state) => {
        const cleaned = expireGuestData(state, now);
        return { state: cleaned.expired ? cleaned.state : null, reply: () => ({ expired: cleaned.expired }) };
      });
      if (![200, 404].includes(outcome.status)) throw new Error("guest retention update failed");
      expired += outcome.body?.expired || 0;
    }
    checked += rows.length;
    if (rows.length < 100) break;
    after = rows.at(-1).slug;
  }
  return { checked, guestsExpired: expired, bookingCleanup: true };
}

export default async function handler(request, response) {
  try {
    const secret = process.env.CRON_SECRET || "";
    const given = String(request.headers?.authorization || "").replace(/^Bearer\s+/i, "");
    if (!secret || !given || !sameSecret(given, secret)) return send(response, 401, { error: "Not allowed." });
    const settings = config();
    if (!settings) return send(response, 503, { error: "No database." });
    const job = request.query?.job;
    const now = new Date();
    if (job === "reminders") return send(response, 200, { job, push: Boolean(pushConfig()), ...(await reminders(settings, now)) });
    if (job === "weekly") return send(response, 200, { job, push: Boolean(pushConfig()), ...(await weekly(settings, now)) });
    if (job === "retention") return send(response, 200, { job, ...(await retention(settings, now)) });
    return send(response, 400, { error: "Unknown job." });
  } catch (error) {
    console.error("cron failed:", error);
    if (response.headersSent) return undefined;
    return send(response, 502, { error: "The job failed." });
  }
}
