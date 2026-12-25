import { test } from "node:test";
import assert from "node:assert/strict";
import { applyRsvp, cleanRsvpNote, normalizeRsvp, pruneRsvpNotes } from "../lib/hangout.js";
import { mergeMemberRsvp } from "../lib/hangout-history.js";
import { guestUpdateFrom } from "../lib/guests.js";

const occurrence = { start: new Date("2026-12-27T19:00:00Z") };
const plan = (rsvp) => ({ id: "p1", rsvp });

test("reason: a reason is trimmed, one line, and at most 80 characters", () => {
  assert.equal(cleanRsvpNote("  can come   after 8\n  "), "can come after 8");
  assert.equal(cleanRsvpNote("x".repeat(200)).length, 80);
  assert.equal(cleanRsvpNote(42), "");
});

test("reason: saved for maybe and can't make it, never for yes", () => {
  const maybe = applyRsvp(plan(), occurrence, "ana", "maybe", "can come after 8");
  assert.deepEqual(maybe.notes, { ana: "can come after 8" });
  const yes = applyRsvp(plan(maybe), occurrence, "ana", "yes", "should not stick");
  assert.equal(yes.notes, undefined);
});

test("reason: changing the answer by a tap drops the old reason", () => {
  const maybe = applyRsvp(plan(), occurrence, "ana", "maybe", "after 8");
  const no = applyRsvp(plan(maybe), occurrence, "ana", "no");
  assert.equal(no.answers.ana, "no");
  assert.equal(no.notes, undefined);
});

test("reason: saving a reason keeps the answer, and an empty reason clears it", () => {
  const maybe = applyRsvp(plan(), occurrence, "ana", "maybe", "after 8");
  const kept = applyRsvp(plan(maybe), occurrence, "ana", "maybe", "after 9");
  assert.equal(kept.answers.ana, "maybe");
  assert.equal(kept.notes.ana, "after 9");
  const cleared = applyRsvp(plan(kept), occurrence, "ana", "maybe", "");
  assert.equal(cleared.answers.ana, "maybe");
  assert.equal(cleared.notes, undefined);
});

test("reason: another person's reason is kept when I answer", () => {
  const first = applyRsvp(plan(), occurrence, "ana", "maybe", "after 8");
  const second = applyRsvp(plan(first), occurrence, "ben", "no", "work");
  assert.equal(second.notes.ana, "after 8");
  assert.equal(second.notes.ben, "work");
});

test("reason: a reason from an earlier date doesn't count", () => {
  const old = { at: "2026-12-20T19:00:00.000Z", answers: { ana: "maybe" }, notes: { ana: "old" } };
  const next = applyRsvp(plan(old), occurrence, "ben", "yes");
  assert.equal(next.notes, undefined);
  assert.deepEqual(next.answers, { ben: "yes" });
});

test("reason: normalizing drops reasons without an answer or with too long text", () => {
  const rsvp = normalizeRsvp({
    at: "2026-12-27T19:00:00Z",
    answers: { ana: "maybe", ben: "yes" },
    notes: { ana: "x".repeat(120), ben: "should go", cy: "no answer" },
  });
  assert.equal(rsvp.notes.ana.length, 80);
  assert.equal(rsvp.notes.ben, undefined);
  assert.equal(rsvp.notes.cy, undefined);
});

test("reason: pruneRsvpNotes keeps only maybe and no", () => {
  assert.deepEqual(pruneRsvpNotes({ a: "x", b: "y", c: "z" }, { a: "maybe", b: "yes", c: "no" }), { a: "x", c: "z" });
});

test("reason: a member's save keeps other people's reasons and takes its own from the save", () => {
  const previous = { id: "p1", chosen: "2026-12-27T19:00:00Z", rsvp: { at: "2026-12-27T19:00:00.000Z", answers: { ana: "maybe", ben: "no" }, notes: { ana: "after 8", ben: "work" } } };
  const next = { id: "p1", chosen: "2026-12-27T19:00:00Z", rsvp: { at: "2026-12-27T19:00:00.000Z", answers: { ana: "maybe", ben: "no" }, notes: { ana: "after 8", ben: "work now" } } };
  const merged = mergeMemberRsvp(previous, next, "ben");
  assert.equal(merged.notes.ana, "after 8");
  assert.equal(merged.notes.ben, "work now");
});

test("reason: a guest's update carries their own reason", () => {
  const state = { members: [{ id: "g1", name: "Gia", busy: [], weekly: [] }], plans: [{ id: "p1", chosen: "2026-12-27T19:00:00Z", chosenEnd: "2026-12-27T21:00:00Z", timeZone: "America/Toronto", repeat: "none", timeVotes: {}, rsvp: { at: "2026-12-27T19:00:00.000Z", answers: { g1: "maybe" }, notes: { g1: "after 8" } } }] };
  const update = guestUpdateFrom(state, "g1", new Date("2026-12-20T12:00:00Z"));
  const entry = update.plans.find((item) => item.planId === "p1");
  assert.equal(entry.rsvp.answer, "maybe");
  assert.equal(entry.rsvp.note, "after 8");
});
