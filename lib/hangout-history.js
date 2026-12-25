// Attendance snapshots are saved when a plan's RSVP changes. A snapshot only
// counts as a hangout once its end has passed and both friends answered Yes.

import { nextOccurrence, pruneRsvpNotes } from "./hangout.js";

export const HANGOUT_LIMIT = 200;

const validDate = (value) => typeof value === "string" && Number.isFinite(Date.parse(value));
const recordKey = (entry) => `${entry.planId}:${entry.at}`;

export function normalizeHangouts(value) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  return value.slice(0, HANGOUT_LIMIT).flatMap((entry) => {
    if (!entry || typeof entry.planId !== "string" || !/^[a-zA-Z0-9_-]{1,40}$/.test(entry.planId) || !validDate(entry.at) || !validDate(entry.end) || Date.parse(entry.end) <= Date.parse(entry.at)) return [];
    const key = recordKey(entry);
    if (seen.has(key)) return [];
    seen.add(key);
    const attendees = [...new Set((Array.isArray(entry.attendees) ? entry.attendees : []).filter((id) => typeof id === "string" && /^[a-zA-Z0-9_-]{1,128}$/.test(id)))].slice(0, 40);
    return [{ planId: entry.planId, at: new Date(entry.at).toISOString(), end: new Date(entry.end).toISOString(), attendees }];
  }).sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}

function snapshot(plan, members) {
  if (!plan?.id || !validDate(plan.rsvp?.at) || !plan.chosen) return null;
  const at = new Date(plan.rsvp.at);
  const occurrence = nextOccurrence(plan, new Date(at.getTime() - 1));
  if (!occurrence || occurrence.start.getTime() !== at.getTime() || occurrence.end - occurrence.start > 24 * 60 * 60 * 1000) return null;
  const yes = new Set(Object.entries(plan.rsvp.answers || {}).filter(([, answer]) => answer === "yes").map(([id]) => id));
  const attendees = [...new Set(members.filter((member) => yes.has(member.id) && member.userId).map((member) => member.userId))];
  return { planId: plan.id, at: at.toISOString(), end: occurrence.end.toISOString(), attendees };
}

export function recordHangouts(history, previousPlan, nextPlan, members, now = new Date()) {
  let entries = normalizeHangouts(history);
  const previous = snapshot(previousPlan, members);
  const current = snapshot(nextPlan, members);
  // A future plan that was moved, removed or had its RSVP changed has not
  // happened. Past records remain even after the group starts another plan.
  if (previous && (!current || recordKey(previous) !== recordKey(current)) && Date.parse(previous.end) > now.getTime()) {
    entries = entries.filter((entry) => recordKey(entry) !== recordKey(previous));
  }
  if (current) {
    entries = entries.filter((entry) => recordKey(entry) !== recordKey(current));
    if (current.attendees.length) entries.push(current);
  }
  return normalizeHangouts(entries.sort((a, b) => Date.parse(b.at) - Date.parse(a.at)));
}

export function completedTogether(history, ownId, friendId, now = new Date()) {
  return normalizeHangouts(history).filter((entry) =>
    Date.parse(entry.end) <= now.getTime() && entry.attendees.includes(ownId) && entry.attendees.includes(friendId)
  );
}

/** A workspace save may change only the signed-in member's own RSVP. */
export function mergeMemberRsvp(previousPlan, nextPlan, memberId) {
  const current = nextPlan?.rsvp;
  if (!current) return undefined;
  // The plan's time changed: yeses for the old time no longer count. They are cleared, and the count
  // is kept so the plan can ask people to check again. Each member's answer for the new time is kept.
  const timeChanged = previousPlan?.id === nextPlan.id && previousPlan.chosen && nextPlan.chosen
    && new Date(previousPlan.chosen).getTime() !== new Date(nextPlan.chosen).getTime();
  if (timeChanged) {
    const oldYes = Object.values(previousPlan.rsvp?.answers || {}).filter((answer) => answer === "yes").length;
    const newTime = new Date(nextPlan.chosen).toISOString();
    // Answers are copied only when they were for the new time; an answer for the old time never carries over.
    const sameTime = new Date(current.at).getTime() === new Date(newTime).getTime();
    const answers = sameTime ? { ...current.answers } : {};
    const notes = sameTime ? pruneRsvpNotes(current.notes, answers) : {};
    // Who said yes is kept so the bell can ask exactly those people to check again.
    const who = Object.entries(previousPlan.rsvp?.answers || {}).filter(([, answer]) => answer === "yes").map(([id]) => id).slice(0, 50);
    const stale = oldYes ? { at: previousPlan.chosen, yes: oldYes, who } : null;
    return { at: newTime, answers, ...(Object.keys(notes).length ? { notes } : {}), ...(stale ? { stale } : {}) };
  }
  const sameOccurrence = previousPlan?.id === nextPlan.id && previousPlan?.rsvp?.at === current.at;
  const answers = sameOccurrence ? { ...previousPlan.rsvp.answers } : {};
  if (memberId && current.answers?.[memberId]) answers[memberId] = current.answers[memberId];
  else if (memberId) delete answers[memberId];
  // Each person's reason is kept as it was, except the signed-in member's own, which comes from this save.
  const notes = sameOccurrence ? { ...(previousPlan.rsvp.notes || {}) } : {};
  if (memberId) {
    if (current.notes?.[memberId]) notes[memberId] = current.notes[memberId];
    else delete notes[memberId];
  }
  const kept = pruneRsvpNotes(notes, answers);
  // A stale note stays until the time changes again.
  const stale = sameOccurrence && previousPlan.rsvp.stale ? previousPlan.rsvp.stale : null;
  return { at: current.at, answers, ...(Object.keys(kept).length ? { notes: kept } : {}), ...(stale ? { stale } : {}) };
}

/* A person who leaves a group takes their votes and answers with them. The
 * plan says so once, so the others know why the counts moved. Written on the
 * server when someone leaves; a note from anyone else is dropped. */

export const LEFT_NOTE_DAYS = 7;
const DAY_MS = 24 * 3600 * 1000;

/** The note for one plan, when the people who left had voted, answered or placed a vote on it. */
export function departureNote(plan, departed, now = new Date()) {
  const gone = new Set();
  const left = new Set(departed.map((member) => member.id));
  for (const voters of Object.values(plan?.timeVotes || {})) for (const id of voters || []) if (left.has(id)) gone.add(id);
  for (const place of plan?.places || []) for (const id of place?.voters || []) if (left.has(id)) gone.add(id);
  for (const [id, answer] of Object.entries(plan?.rsvp?.answers || {})) if (left.has(id) && answer) gone.add(id);
  if (!gone.size) return null;
  const names = departed.filter((member) => gone.has(member.id)).map((member) => String(member.name || "Someone").slice(0, 40));
  return { at: now.toISOString(), names: names.slice(0, 5) };
}

/**
 * Sets each plan's leftNote from the stored group, never from the incoming
 * save: a new departure writes a note, otherwise the stored note stays.
 */
export function markDepartures(storedPlans, incomingPlans, departed, now = new Date()) {
  if (!Array.isArray(incomingPlans)) return incomingPlans;
  const before = new Map((storedPlans || []).map((plan) => [plan.id, plan]));
  return incomingPlans.map((plan) => {
    const prior = before.get(plan.id);
    const rest = { ...plan };
    delete rest.leftNote;
    const note = (departed.length && prior && departureNote(prior, departed, now)) || normalizeLeftNote(prior?.leftNote, now);
    return note ? { ...rest, leftNote: note } : rest;
  });
}

/** A stored note, kept for a week and then dropped. */
export function normalizeLeftNote(raw, now = new Date()) {
  if (!raw || !Array.isArray(raw.names)) return null;
  const at = new Date(raw.at);
  if (Number.isNaN(at.getTime()) || now.getTime() - at.getTime() > LEFT_NOTE_DAYS * DAY_MS) return null;
  const names = raw.names.map((name) => String(name || "").slice(0, 40)).filter(Boolean).slice(0, 5);
  return names.length ? { at: at.toISOString(), names } : null;
}
