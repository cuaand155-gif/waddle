// "Not before" / "Not after" hours for one free-times screen (a group, an
// organization or one friend). Whole hours only. The choice lives on this
// device and only changes what that one screen counts as free. It never
// changes anyone's calendar or what anyone else sees.

import { blockedBlocksOn } from "./blocked.js";

export const HOURS_LIMIT_STORAGE = "waddle-hours-limits";

const WHOLE_HOUR = /^([01]\d|2[0-3]):00$/;
const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];
const HOUR_MS = 3600000;

/**
 * Keeps only valid limits. "before" is the first free hour (busy from midnight
 * until then), "after" is the first busy hour (busy until midnight). Returns
 * null when neither is set, and drops "after" when it isn't later than "before".
 */
export function cleanHoursLimit(limit) {
  const before = typeof limit?.before === "string" && WHOLE_HOUR.test(limit.before) && limit.before !== "00:00" ? limit.before : null;
  let after = typeof limit?.after === "string" && WHOLE_HOUR.test(limit.after) && limit.after !== "00:00" ? limit.after : null;
  if (before && after && after <= before) after = null;
  if (!before && !after) return null;
  return { before, after };
}

/** Always-busy style rules for a limit (the same shape lib/blocked.js uses). */
export function hoursLimitRules(limit) {
  const clean = cleanHoursLimit(limit);
  if (!clean) return [];
  const rules = [];
  if (clean.before) rules.push({ days: EVERY_DAY, start: "00:00", end: clean.before });
  if (clean.after) rules.push({ days: EVERY_DAY, start: clean.after, end: "00:00" });
  return rules;
}

/** Busy ranges that a limit adds between two dates (from inclusive, to exclusive). */
export function hoursLimitBusy(limit, from, to) {
  const rules = hoursLimitRules(limit);
  if (!rules.length) return [];
  const ranges = [];
  const cursor = new Date(from);
  cursor.setHours(0, 0, 0, 0);
  const end = new Date(to);
  while (cursor < end) {
    for (const block of blockedBlocksOn(rules, cursor)) ranges.push({ start: new Date(block.start), end: new Date(block.end) });
    cursor.setDate(cursor.getDate() + 1);
  }
  return ranges;
}

/**
 * Cuts busy ranges out of windows ({ day, start, end, hours, ... }). Pieces
 * shorter than minHours are dropped. Result is sorted like findOpenWindows:
 * longest first, then soonest.
 */
export function cutWindows(windows, busy, { minHours = 1 } = {}) {
  const ranges = (busy || []).map((block) => [new Date(block.start).getTime(), new Date(block.end).getTime()]);
  const out = [];
  for (const window of windows) {
    let pieces = [[window.start.getTime(), window.end.getTime()]];
    for (const [from, to] of ranges) {
      pieces = pieces.flatMap(([start, end]) => {
        if (to <= start || from >= end) return [[start, end]];
        return [...(start < from ? [[start, from]] : []), ...(to < end ? [[to, end]] : [])];
      });
    }
    for (const [start, end] of pieces) {
      const hours = Math.round((end - start) / HOUR_MS);
      if (hours >= minHours) out.push({ ...window, start: new Date(start), end: new Date(end), hours });
    }
  }
  return out.sort((a, b) => b.hours - a.hours || a.start - b.start);
}
