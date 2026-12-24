import { test } from "node:test";
import assert from "node:assert/strict";
import { addSomeday, decideSomedayProposal, mergeSomedayProposals, proposeSomedayChange, PROPOSALS_MAX } from "../lib/someday.js";

const ids = { a: "m_aaaaaaaa", b: "m_bbbbbbbb", idea: "someday_1a2b3c4d", other: "someday_9z9z9z9z" };
const now = "2026-12-24T12:00:00.000Z";
const base = () => addSomeday([], { id: ids.idea, title: "Ski weekend", memberId: ids.a, now }).list;

test("a member suggests a change; nothing changes until it is accepted", () => {
  const out = proposeSomedayChange(base(), ids.idea, { title: "Ski trip", note: "Mont Tremblant" }, { id: "p_11111111", memberId: ids.b, now });
  const item = out.list[0];
  assert.equal(item.title, "Ski weekend", "the title is unchanged until accepted");
  assert.equal(item.proposals.length, 1);
  assert.deepEqual(item.proposals[0].changes, { title: "Ski trip", note: "Mont Tremblant" });
});

test("only an organizer or the owner can accept, and accepting applies the change", () => {
  const list = proposeSomedayChange(base(), ids.idea, { title: "Ski trip" }, { id: "p_11111111", memberId: ids.b, now }).list;
  assert.match(decideSomedayProposal(list, ids.idea, "p_11111111", true, false).error, /Only an organizer/);
  const accepted = decideSomedayProposal(list, ids.idea, "p_11111111", true, true).list[0];
  assert.equal(accepted.title, "Ski trip");
  assert.deepEqual(accepted.proposals, []);
});

test("declining removes the suggestion and leaves the idea as it was", () => {
  const list = proposeSomedayChange(base(), ids.idea, { title: "Ski trip" }, { id: "p_11111111", memberId: ids.b, now }).list;
  const declined = decideSomedayProposal(list, ids.idea, "p_11111111", false, true).list[0];
  assert.equal(declined.title, "Ski weekend");
  assert.deepEqual(declined.proposals, []);
});

test("a suggestion cannot take a title already on the list, and empty suggestions are refused", () => {
  const two = addSomeday(base(), { id: ids.other, title: "Pottery", memberId: ids.a, now }).list;
  assert.match(proposeSomedayChange(two, ids.idea, { title: "pottery" }, { id: "p_22222222", memberId: ids.b, now }).error, /already on the list/);
  assert.match(proposeSomedayChange(two, ids.idea, {}, { id: "p_22222222", memberId: ids.b, now }).error, /Nothing to change/);
  assert.match(proposeSomedayChange(two, ids.idea, { kind: "spaceship" }, { id: "p_22222222", memberId: ids.b, now }).error, /Nothing to change/);
});

test("suggestions are capped per idea", () => {
  let list = base();
  for (let i = 0; i < PROPOSALS_MAX; i++) list = proposeSomedayChange(list, ids.idea, { note: `n${i}` }, { id: `p_0000000${i}`, memberId: ids.b, now }).list;
  assert.match(proposeSomedayChange(list, ids.idea, { note: "one more" }, { id: "p_99999999", memberId: ids.b, now }).error, /enough suggestions/);
});

test("a member who cannot organize can only add their own suggestions on save", () => {
  const stored = proposeSomedayChange(base(), ids.idea, { note: "first" }, { id: "p_11111111", memberId: ids.a, now }).list;
  const sent = [{ ...stored[0], proposals: [] }];
  const kept = mergeSomedayProposals(stored, sent, false, ids.b);
  assert.equal(kept[0].proposals.length, 1, "the stored suggestion stays");
  const mine = proposeSomedayChange(stored, ids.idea, { note: "mine" }, { id: "p_22222222", memberId: ids.b, now }).list;
  const merged = mergeSomedayProposals(stored, mine, false, ids.b);
  assert.deepEqual(merged[0].proposals.map((entry) => entry.id), ["p_11111111", "p_22222222"]);
  const forged = [{ ...stored[0], proposals: [{ id: "p_33333333", by: ids.a, at: now, changes: { title: "Forged" } }] }];
  assert.equal(mergeSomedayProposals(stored, forged, false, ids.b)[0].proposals.some((entry) => entry.id === "p_33333333"), false, "no suggestion in someone else's name");
});

test("an organizer keeps what the save says, so accepting and declining work", () => {
  const stored = proposeSomedayChange(base(), ids.idea, { note: "x" }, { id: "p_11111111", memberId: ids.b, now }).list;
  const decided = [{ ...stored[0], proposals: [] }];
  assert.deepEqual(mergeSomedayProposals(stored, decided, true, ids.a)[0].proposals, []);
});
