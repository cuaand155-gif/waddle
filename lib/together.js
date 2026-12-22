// Together: a friend group's passport and memory book.
//
// A passport stamp is earned by a plan whose chosen time has passed. Stamps are
// derived from the plans, so one plan can't give two stamps, and removing or
// moving a plan never takes away a stamp that was already earned. Memories are
// short notes that members attach to a stamp. Guests never see or write them.
//
// Imported by the browser app and the serverless API, so keep it dependency-free.

import { nextOccurrence } from "./hangout.js";

export const MEMORY_LIMIT = 200;
export const MEMORY_TEXT = 280;

// Original drawn stamp designs (no outside art). The browser draws one per design name.
export const STAMP_DESIGNS = ["food", "creative", "outdoors", "travel", "culture", "home", "virtual"];

const validDate = (value) => typeof value === "string" && Number.isFinite(Date.parse(value));
const idPattern = /^[a-zA-Z0-9_-]{1,64}$/;

function text(value, max) {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim().slice(0, max);
}

/** A stable design for a plan: the same plan always gets the same stamp. */
export function designFor(planId) {
  let hash = 0;
  for (const ch of String(planId)) hash = (hash * 31 + ch.charCodeAt(0)) | 0;
  return STAMP_DESIGNS[Math.abs(hash) % STAMP_DESIGNS.length];
}

/**
 * The stamps a group has earned: one per plan whose chosen time has ended.
 * A plan with no chosen time, or one still to come, earns nothing yet.
 */
export function completedStamps(plans, now = new Date()) {
  const stamps = [];
  for (const plan of Array.isArray(plans) ? plans : []) {
    if (!plan?.id || !validDate(plan.chosen)) continue;
    const at = new Date(plan.chosen);
    // The occurrence that starts at the chosen time (a repeating plan's round, or the one-off time).
    const occurrence = nextOccurrence(plan, new Date(at.getTime() - 1));
    if (!occurrence || occurrence.start.getTime() !== at.getTime()) continue;
    if (occurrence.end.getTime() > now.getTime()) continue;
    stamps.push({
      id: `${plan.id}:${at.toISOString()}`,
      planId: plan.id,
      at: at.toISOString(),
      end: occurrence.end.toISOString(),
      activity: plan.activity,
      location: plan.location || "",
      design: designFor(plan.id),
    });
  }
  return stamps.sort((a, b) => b.at.localeCompare(a.at));
}

export const STAMP_LIMIT = 200;

/**
 * Stored stamps (the passport's record): valid ones only, each with the id it was earned under.
 * The id is `planId:at`, so one plan's round can earn only one stamp. Newest first, capped.
 */
export function normalizeStamps(input) {
  if (!Array.isArray(input)) return [];
  const seen = new Set();
  const stamps = [];
  for (const raw of input) {
    if (!raw || typeof raw !== "object") continue;
    const planId = typeof raw.planId === "string" && idPattern.test(raw.planId) ? raw.planId : null;
    if (!planId || !validDate(raw.at) || !validDate(raw.end)) continue;
    const at = new Date(raw.at).toISOString();
    const id = `${planId}:${at}`;
    const activity = text(raw.activity, 80);
    if (!activity || seen.has(id)) continue;
    seen.add(id);
    stamps.push({
      id,
      planId,
      at,
      end: new Date(raw.end).toISOString(),
      activity,
      location: text(raw.location, 80),
      design: designFor(planId),
    });
  }
  return stamps.sort((a, b) => b.at.localeCompare(a.at)).slice(0, STAMP_LIMIT);
}

/**
 * The passport: every stamp already earned (kept even when its plan is later removed, moved or
 * pushed out of the group's plan list) plus any stamp earned by a plan that has now ended.
 */
export function mergeStamps(stored, plans, now = new Date()) {
  const byId = new Map(normalizeStamps(stored).map((stamp) => [stamp.id, stamp]));
  for (const stamp of completedStamps(plans, now)) if (!byId.has(stamp.id)) byId.set(stamp.id, stamp);
  return [...byId.values()].sort((a, b) => b.at.localeCompare(a.at)).slice(0, STAMP_LIMIT);
}

/**
 * Tidies stored memories: valid ones only, attached to a stamp this group has (a plan's chosen
 * time, or a stamp already earned), written by someone still in the group. Oldest first, capped.
 */
export function normalizeMemories(input, plans, memberIds, stamps = []) {
  if (!Array.isArray(input)) return [];
  const chosenBy = new Map((Array.isArray(plans) ? plans : []).filter((plan) => plan?.id && plan.chosen).map((plan) => [plan.id, new Date(plan.chosen).toISOString()]));
  const earned = new Map((Array.isArray(stamps) ? stamps : []).map((stamp) => [stamp.planId, stamp.at]));
  const seen = new Set();
  const memories = [];
  for (const raw of input) {
    if (!raw || typeof raw !== "object") continue;
    const id = typeof raw.id === "string" && idPattern.test(raw.id) ? raw.id : null;
    const planId = typeof raw.planId === "string" ? raw.planId : null;
    const body = text(raw.text, MEMORY_TEXT);
    if (!id || !planId || !body || seen.has(id)) continue;
    const at = validDate(raw.at) ? new Date(raw.at).toISOString() : null;
    if (!at || (chosenBy.get(planId) !== at && earned.get(planId) !== at)) continue;
    if (typeof raw.authorId !== "string" || !memberIds.has(raw.authorId)) continue;
    seen.add(id);
    memories.push({
      id,
      planId,
      at: new Date(raw.at).toISOString(),
      authorId: raw.authorId,
      text: body,
      createdAt: validDate(raw.createdAt) ? new Date(raw.createdAt).toISOString() : new Date().toISOString(),
    });
  }
  return memories
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .slice(-MEMORY_LIMIT);
}

/**
 * A member's save may add or delete only their own memories. Everyone else's
 * stay exactly as stored. A save that doesn't carry a memories list at all (an
 * older page) changes nothing.
 */
export function mergeMemberMemories(storedMemories, incomingMemories, callerId, now = new Date()) {
  const stored = Array.isArray(storedMemories) ? storedMemories : [];
  if (!Array.isArray(incomingMemories) || !callerId) return stored;
  const sent = incomingMemories.filter((memory) => memory && typeof memory === "object");
  const others = stored.filter((memory) => memory.authorId !== callerId);
  const ownStored = new Map(stored.filter((memory) => memory.authorId === callerId).map((memory) => [memory.id, memory]));
  const taken = new Set(stored.filter((memory) => memory.authorId !== callerId).map((memory) => memory.id));
  const own = [];
  for (const memory of sent) {
    if (typeof memory.id !== "string" || taken.has(memory.id)) continue;
    if (ownStored.has(memory.id)) {
      // Keep your own memory as stored: it can be deleted, not rewritten here.
      own.push(ownStored.get(memory.id));
      ownStored.delete(memory.id);
      continue;
    }
    own.push({ ...memory, authorId: callerId, createdAt: new Date(now).toISOString() });
  }
  return [...others, ...own];
}

/** Adds one memory to a list (used by the browser before it saves). */
export function addMemoryTo(memories, memory) {
  const list = Array.isArray(memories) ? memories : [];
  return [...list, memory];
}

/** Keeps every memory except the one with this id that `memberId` wrote. */
export function removeOwnMemory(memories, id, memberId) {
  return (Array.isArray(memories) ? memories : []).filter((memory) => !(memory.id === id && memory.authorId === memberId));
}

/** The memories for one stamp, oldest first. */
export function memoriesFor(memories, stamp) {
  return (Array.isArray(memories) ? memories : [])
    .filter((memory) => memory.planId === stamp.planId && memory.at === stamp.at)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}
