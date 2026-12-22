import test from "node:test";
import assert from "node:assert/strict";
import { addMemoryTo, completedStamps, designFor, memoriesFor, mergeMemberMemories, normalizeMemories, removeOwnMemory } from "../lib/together.js";
import { normalizeWorkspaceState } from "../lib/planner.js";
import { guestView } from "../lib/guests.js";

const NOW = new Date("2026-12-22T12:00:00Z");
const past = { id: "plan_past", activity: "Picnic", chosen: "2026-12-10T15:00:00Z", chosenEnd: "2026-12-10T17:00:00Z", location: "Riverside Park", createdAt: "2026-12-01T00:00:00Z" };
const future = { id: "plan_future", activity: "Games", chosen: "2026-12-30T19:00:00Z", chosenEnd: "2026-12-30T21:00:00Z", createdAt: "2026-12-01T00:00:00Z" };
const undecided = { id: "plan_open", activity: "Brunch?", createdAt: "2026-12-01T00:00:00Z" };

test("a plan earns one stamp once its chosen time has ended", () => {
  const stamps = completedStamps([past, future, undecided], NOW);
  assert.equal(stamps.length, 1);
  assert.equal(stamps[0].planId, "plan_past");
  assert.equal(stamps[0].activity, "Picnic");
  assert.equal(stamps[0].location, "Riverside Park");
  assert.equal(stamps[0].at, "2026-12-10T15:00:00.000Z");
});

test("a stamp is not earned while the plan is still on", () => {
  const during = completedStamps([past], new Date("2026-12-10T16:00:00Z"));
  assert.equal(during.length, 0);
});

test("a stamp's design is stable for its plan", () => {
  assert.equal(designFor("plan_past"), designFor("plan_past"));
  assert.ok(["food", "creative", "outdoors", "travel", "culture", "home", "virtual"].includes(designFor("plan_past")));
});

test("moving a finished plan to a new time keeps the old stamp out of its memories", () => {
  const moved = { ...past, chosen: "2026-12-11T15:00:00Z", chosenEnd: "2026-12-11T17:00:00Z" };
  const memories = normalizeMemories([{ id: "m1", planId: "plan_past", at: "2026-12-10T15:00:00Z", authorId: "a", text: "Lovely" }], [moved], new Set(["a"]));
  assert.equal(memories.length, 0);
});

test("memories are cleaned: valid, attached, written by a member, trimmed", () => {
  const members = new Set(["a", "b"]);
  const raw = [
    { id: "m1", planId: "plan_past", at: "2026-12-10T15:00:00Z", authorId: "a", text: "  Sunny   day  ", createdAt: "2026-12-11T00:00:00Z" },
    { id: "m2", planId: "plan_past", at: "2026-12-10T15:00:00Z", authorId: "gone", text: "Removed member" },
    { id: "m3", planId: "missing", at: "2026-12-10T15:00:00Z", authorId: "a", text: "No plan" },
    { id: "m4", planId: "plan_past", at: "2026-12-10T15:00:00Z", authorId: "b", text: "x".repeat(400) },
    { id: "bad id!", planId: "plan_past", at: "2026-12-10T15:00:00Z", authorId: "a", text: "bad id" },
    { id: "m5", planId: "plan_past", at: "2026-12-10T15:00:00Z", authorId: "a", text: "   " },
  ];
  const kept = normalizeMemories(raw, [past], members);
  assert.deepEqual(kept.map((memory) => memory.id), ["m1", "m4"]);
  assert.equal(kept[0].text, "Sunny day");
  assert.equal(kept[1].text.length, 280);
});

test("a member's save adds and deletes only their own memories", () => {
  const stored = [
    { id: "m1", planId: "p", at: "t", authorId: "a", text: "Mine", createdAt: "2026-12-11T00:00:00Z" },
    { id: "m2", planId: "p", at: "t", authorId: "b", text: "Theirs", createdAt: "2026-12-11T00:00:00Z" },
  ];
  // a sends: their memory m1 is deleted, a new one added, and b's m2 is "edited" (must be ignored)
  const incoming = [
    { id: "m2", planId: "p", at: "t", authorId: "a", text: "Forged" },
    { id: "m9", planId: "p", at: "t", authorId: "b", text: "New from a" },
  ];
  const merged = mergeMemberMemories(stored, incoming, "a", new Date("2026-12-12T00:00:00Z"));
  const byId = Object.fromEntries(merged.map((memory) => [memory.id, memory]));
  assert.equal(byId.m2.text, "Theirs");
  assert.equal(byId.m2.authorId, "b");
  assert.equal(byId.m1, undefined, "omitting your own memory deletes it");
  assert.equal(byId.m9.authorId, "a", "a new memory is stamped with the caller");
  assert.equal(byId.m9.createdAt, "2026-12-12T00:00:00.000Z");
});

test("a save without a memories list leaves every memory alone", () => {
  const stored = [{ id: "m1", planId: "p", at: "t", authorId: "a", text: "Keep", createdAt: "2026-12-11T00:00:00Z" }];
  assert.deepEqual(mergeMemberMemories(stored, undefined, "a"), stored);
  assert.deepEqual(mergeMemberMemories(stored, [], null), stored, "no caller: nothing changes");
});

test("workspace state keeps memories only on their plan, and guests never see them", () => {
  const state = normalizeWorkspaceState({
    name: "Crew",
    members: [{ id: "a", name: "Alex", busy: [], weekly: [] }, { id: "b", name: "Bo", busy: [], weekly: [] }],
    plans: [past],
    memories: [{ id: "m1", planId: "plan_past", at: "2026-12-10T15:00:00.000Z", authorId: "a", text: "Lovely", createdAt: "2026-12-11T00:00:00Z" }],
  });
  assert.equal(state.memories.length, 1);
  assert.equal(memoriesFor(state.memories, completedStamps(state.plans, NOW)[0]).length, 1);
  const guest = guestView(state);
  assert.equal("memories" in guest, false);
  assert.equal(JSON.stringify(guest).includes("Lovely"), false);
});

test("helpers add and remove only what they should", () => {
  const list = addMemoryTo([], { id: "m1", planId: "p", at: "t", authorId: "a", text: "x", createdAt: "c" });
  assert.equal(list.length, 1);
  assert.equal(removeOwnMemory(list, "m1", "b").length, 1, "someone else can't remove it");
  assert.equal(removeOwnMemory(list, "m1", "a").length, 0);
});

test("a member who leaves the group takes their memories with them, like their comments", () => {
  const withBoth = normalizeWorkspaceState({
    name: "Crew",
    members: [{ id: "a", name: "Alex", busy: [], weekly: [] }, { id: "b", name: "Bo", busy: [], weekly: [] }],
    plans: [past],
    memories: [
      { id: "m1", planId: "plan_past", at: "2026-12-10T15:00:00.000Z", authorId: "a", text: "Stays", createdAt: "2026-12-11T00:00:00Z" },
      { id: "m2", planId: "plan_past", at: "2026-12-10T15:00:00.000Z", authorId: "b", text: "Leaves", createdAt: "2026-12-11T00:00:00Z" },
    ],
  });
  assert.equal(withBoth.memories.length, 2);
  const afterLeaving = normalizeWorkspaceState({ ...withBoth, members: withBoth.members.filter((member) => member.id !== "b"), memories: withBoth.memories });
  assert.deepEqual(afterLeaving.memories.map((memory) => memory.id), ["m1"]);
});

import { mergeStamps, normalizeStamps } from "../lib/together.js";

test("an earned stamp stays after its plan is removed from the group", () => {
  const earned = mergeStamps([], [past], NOW);
  assert.equal(earned.length, 1);
  const afterRemoval = mergeStamps(earned, [], NOW);
  assert.equal(afterRemoval.length, 1, "removing the plan takes no stamp away");
  assert.equal(afterRemoval[0].id, earned[0].id);
});

test("a stored stamp is not changed by a later edit to its plan", () => {
  const earned = mergeStamps([], [past], NOW);
  const renamed = mergeStamps(earned, [{ ...past, activity: "Something else" }], NOW);
  assert.equal(renamed.length, 1);
  assert.equal(renamed[0].activity, "Picnic");
});

test("stamps stored with bad data are dropped, and the same plan round never earns twice", () => {
  const stamps = normalizeStamps([
    { planId: "plan_past", at: "2026-12-10T15:00:00Z", end: "2026-12-10T17:00:00Z", activity: "Picnic" },
    { planId: "plan_past", at: "2026-12-10T15:00:00Z", end: "2026-12-10T17:00:00Z", activity: "Picnic again" },
    { planId: "bad id!", at: "2026-12-10T15:00:00Z", end: "2026-12-10T17:00:00Z", activity: "x" },
    { planId: "plan_x", at: "not a date", end: "2026-12-10T17:00:00Z", activity: "x" },
    { planId: "plan_y", at: "2026-12-10T15:00:00Z", end: "2026-12-10T17:00:00Z", activity: "" },
  ]);
  assert.equal(stamps.length, 1);
  assert.equal(stamps[0].id, "plan_past:2026-12-10T15:00:00.000Z");
  assert.equal(stamps[0].activity, "Picnic");
});

test("the passport keeps stamps for plans the group's plan list has pushed out", () => {
  const many = Array.from({ length: 14 }, (_, i) => ({
    id: `plan_${i}`,
    activity: `Hangout ${i}`,
    chosen: `2026-11-${String(i + 1).padStart(2, "0")}T15:00:00Z`,
    chosenEnd: `2026-11-${String(i + 1).padStart(2, "0")}T17:00:00Z`,
    createdAt: "2026-10-01T00:00:00Z",
  }));
  const state = normalizeWorkspaceState({ name: "Crew", members: [{ id: "a", name: "Alex", busy: [], weekly: [] }], plans: many });
  assert.ok(state.plans.length <= 12, "the plan list is still capped");
  const stamps = mergeStamps(state.stamps, state.plans, NOW);
  assert.equal(stamps.length, 14, "all 14 earned stamps are kept");
});

test("a guest's view carries the passport stamps but no memories", () => {
  const state = normalizeWorkspaceState({
    name: "Crew",
    members: [{ id: "a", name: "Alex", busy: [], weekly: [] }],
    plans: [past],
    memories: [{ id: "m1", planId: "plan_past", at: "2026-12-10T15:00:00.000Z", authorId: "a", text: "Secret note", createdAt: "2026-12-11T00:00:00Z" }],
  });
  const guest = guestView(state);
  assert.equal(guest.stamps.length, 1);
  assert.equal(guest.stamps[0].activity, "Picnic");
  assert.equal(JSON.stringify(guest).includes("Secret note"), false);
  assert.equal("memories" in guest, false);
});

test("a memory can stay on a stamp that was earned before its plan moved or was removed", () => {
  const earned = mergeStamps([], [past], NOW);
  const state = normalizeWorkspaceState({
    name: "Crew",
    members: [{ id: "a", name: "Alex", busy: [], weekly: [] }],
    plans: [],
    stamps: earned,
    memories: [{ id: "m1", planId: "plan_past", at: "2026-12-10T15:00:00.000Z", authorId: "a", text: "Still here", createdAt: "2026-12-11T00:00:00Z" }],
  });
  assert.equal(state.stamps.length, 1);
  assert.equal(state.memories.length, 1, "the memory is kept with its stamp");
});
