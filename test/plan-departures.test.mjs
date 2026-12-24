import { test } from "node:test";
import assert from "node:assert/strict";
import { departureNote, markDepartures, normalizeLeftNote, LEFT_NOTE_DAYS } from "../lib/hangout-history.js";
import { normalizeWorkspaceState } from "../lib/planner.js";
import { suggestBestTime } from "../lib/hangout.js";

const T1 = "2026-12-30T19:00:00.000Z";
const T2 = "2026-12-31T19:00:00.000Z";
const NOW = new Date("2026-12-28T12:00:00.000Z");
const sam = { id: "m1", name: "Sam" };
const jo = { id: "m2", name: "Jo" };
const plan = {
  id: "p1", activity: "Ramen",
  timeVotes: { [T1]: ["m1", "m2"], [T2]: ["m2"] },
  places: [{ id: "pl1", name: "Noodle bar", voters: ["m1"] }],
  rsvp: { at: T1, answers: { m1: "yes", m2: "maybe" } },
};

test("a plan notes who left, when they had voted, placed a vote or answered", () => {
  assert.deepEqual(departureNote(plan, [sam], NOW), { at: NOW.toISOString(), names: ["Sam"] });
  assert.equal(departureNote(plan, [{ id: "m9", name: "Ren" }], NOW), null, "someone with no part in the plan leaves no note");
});

test("the note is written on the server save, and a note sent by a member is replaced", () => {
  const stored = [plan];
  const incoming = [{ ...plan, leftNote: { at: NOW.toISOString(), names: ["Forged"] } }];
  const [saved] = markDepartures(stored, incoming, [sam], NOW);
  assert.deepEqual(saved.leftNote.names, ["Sam"]);
  // A save with no departure keeps the stored note and drops any new text sent in.
  const withNote = [{ ...plan, leftNote: { at: NOW.toISOString(), names: ["Sam"] } }];
  const [kept] = markDepartures(withNote, [{ ...plan, leftNote: { at: NOW.toISOString(), names: ["Forged"] } }], [], NOW);
  assert.deepEqual(kept.leftNote.names, ["Sam"]);
});

test("a stored note expires after a week", () => {
  const at = new Date(NOW.getTime() - (LEFT_NOTE_DAYS + 1) * 24 * 3600 * 1000);
  assert.equal(normalizeLeftNote({ at: at.toISOString(), names: ["Sam"] }, NOW), null);
  assert.deepEqual(normalizeLeftNote({ at: NOW.toISOString(), names: ["Sam", ""] }, NOW), { at: NOW.toISOString(), names: ["Sam"] });
});

test("after a member leaves, the leader is recalculated from the votes that remain", () => {
  // Sam and Jo tie on the earlier time; Jo and Ren back the later one. Before Sam leaves the tie goes to the
  // earlier time, and after he leaves the later time leads.
  const votes = { [T1]: ["m1", "m2"], [T2]: ["m2", "m3"] };
  const plans = [{ id: "p1", activity: "Ramen", timeVotes: votes, createdBy: "m2" }];
  const beforeLeave = normalizeWorkspaceState({
    members: [{ id: "m1", name: "Sam" }, { id: "m2", name: "Jo" }, { id: "m3", name: "Ren" }],
    plans,
  }).plans[0];
  const optionsBefore = Object.entries(beforeLeave.timeVotes).map(([start, voters]) => ({ start, end: start, voters, free: 1 }));
  assert.equal(new Date(suggestBestTime(optionsBefore, { memberCount: 3, now: NOW }).start).toISOString(), T1);

  const afterLeave = normalizeWorkspaceState({
    members: [{ id: "m2", name: "Jo" }, { id: "m3", name: "Ren" }],
    plans: [{ ...plans[0], leftNote: { at: NOW.toISOString(), names: ["Sam"] } }],
  }).plans[0];
  assert.deepEqual(afterLeave.timeVotes, { [T1]: ["m2"], [T2]: ["m2", "m3"] });
  const optionsAfter = Object.entries(afterLeave.timeVotes).map(([start, voters]) => ({ start, end: start, voters, free: 1 }));
  assert.equal(new Date(suggestBestTime(optionsAfter, { memberCount: 2, now: NOW }).start).toISOString(), T2);
  assert.deepEqual(afterLeave.leftNote.names, ["Sam"]);
});
