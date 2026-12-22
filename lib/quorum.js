// Quorum: "happens if 4 say yes". A plan can say how many people need to be
// going before the group is set. It is a display and a suggestion only: it
// never picks a time, never cancels anything and never tells anyone it's on
// (CLAUDE.md: best time is a suggestion, a person always picks). It counts the
// current occurrence's "yes" answers from lib/hangout.js, so a repeating plan
// starts again at zero for each date.

import { rsvpSummary } from "./hangout.js";

export const QUORUM_MIN = 2;
export const QUORUM_MAX = 50;

/** A whole number from QUORUM_MIN to QUORUM_MAX, or null when the plan has no quorum. */
export function normalizeQuorum(value) {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isInteger(number) && number >= QUORUM_MIN && number <= QUORUM_MAX ? number : null;
}

/**
 * How many are going against what's needed for this occurrence. Null when the
 * plan sets no quorum or has no time yet.
 */
export function quorumStatus(plan, occurrence, members = []) {
  const needed = normalizeQuorum(plan?.quorum);
  if (!needed || !occurrence) return null;
  const going = rsvpSummary(plan, occurrence, members).yes.length;
  return { going, needed, met: going >= needed, remaining: Math.max(0, needed - going) };
}

/** The line the plan card shows: "2 of 4 needed to go", or "Quorum met · 4 of 4 going". */
export function quorumText(status) {
  if (!status) return "";
  if (status.met) return `Quorum met · ${status.going} of ${status.needed} going`;
  return `${status.going} of ${status.needed} needed to go`;
}
