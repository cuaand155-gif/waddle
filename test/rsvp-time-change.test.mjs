import { test } from "node:test";
import assert from "node:assert/strict";
import { mergeMemberRsvp } from "../lib/hangout-history.js";
import { normalizeRsvp, rsvpAnswers } from "../lib/hangout.js";

const OLD = "2026-12-31T19:00:00.000Z";
const NEW = "2026-12-31T20:00:00.000Z";
const answers = { m1: "yes", m2: "yes", m3: "maybe" };
const before = { id: "p1", chosen: OLD, rsvp: { at: OLD, answers } };

test("moving the time clears earlier yeses and keeps how many there were", () => {
  const next = { ...before, chosen: NEW, rsvp: { at: OLD, answers } };
  const merged = mergeMemberRsvp(before, next, "m9");
  assert.deepEqual(merged.answers, {});
  assert.equal(merged.at, new Date(NEW).toISOString());
  assert.deepEqual(merged.stale, { at: OLD, yes: 2 });
  assert.deepEqual(rsvpAnswers({ rsvp: merged }, { start: new Date(NEW) }), {}, "nothing counts for the new time yet");
});

test("the same time keeps the answers and adds no stale note", () => {
  const next = { ...before, rsvp: { at: OLD, answers } };
  const merged = mergeMemberRsvp(before, next, "m9");
  assert.deepEqual(merged.answers, answers);
  assert.equal(merged.stale, undefined);
});

test("a member's own answer for the new time survives the change", () => {
  const next = { ...before, chosen: NEW, rsvp: { at: NEW, answers: { m4: "yes" } } };
  const merged = mergeMemberRsvp(before, next, "m4");
  assert.deepEqual(merged.answers, { m4: "yes" });
  assert.deepEqual(merged.stale, { at: OLD, yes: 2 });
});

test("the stale note stays on later saves of the same time and is dropped when the time changes again", () => {
  const moved = { id: "p1", chosen: NEW, rsvp: { at: NEW, answers: {}, stale: { at: OLD, yes: 2 } } };
  const again = mergeMemberRsvp(moved, { ...moved, rsvp: { at: NEW, answers: {} } }, "m9");
  assert.deepEqual(again.stale, { at: OLD, yes: 2 });
  const back = mergeMemberRsvp(moved, { ...moved, chosen: OLD, rsvp: { at: NEW, answers: {} } }, "m9");
  assert.deepEqual(back.answers, {});
  assert.equal(back.stale, undefined, "no yeses were counted for the new time, so no note");
});

test("the normalizer keeps a valid stale note and drops a bad one", () => {
  const good = normalizeRsvp({ at: NEW, answers: {}, stale: { at: OLD, yes: 2 } }, null);
  assert.deepEqual(good.stale, { at: new Date(OLD).toISOString(), yes: 2 });
  assert.equal(normalizeRsvp({ at: NEW, answers: {}, stale: { at: "nope", yes: 2 } }, null).stale, undefined);
  assert.equal(normalizeRsvp({ at: NEW, answers: {}, stale: { at: OLD, yes: -1 } }, null).stale, undefined);
});
