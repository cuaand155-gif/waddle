// Roles: owner (ownerId), organizer (plans and polls), member (votes and suggests).
import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeWorkspaceState } from "../lib/planner.js";
import { canOrganize, planEditDenied } from "../api/workspace.js";

const OWNER = "user-owner";
const ORG = "user-org";
const MEMBER = "user-member";

function group(extra = {}) {
  return normalizeWorkspaceState({
    name: "Crew",
    ownerId: OWNER,
    members: [
      { id: "m-owner", name: "Owen", userId: OWNER },
      { id: "m-org", name: "Olga", userId: ORG, role: "organizer" },
      { id: "m-member", name: "Mo", userId: MEMBER },
    ],
    plans: [{ id: "plan-1", activity: "Dinner", createdBy: "m-owner", chosen: null }],
    ...extra,
  });
}

test("the organizer role survives normalizing; anything else is a plain member", () => {
  const state = group({
    members: [
      { id: "a", name: "A", userId: "u-a", role: "organizer" },
      { id: "b", name: "B", userId: "u-b", role: "admin" },
    ],
  });
  assert.equal(state.members[0].role, "organizer");
  assert.equal(state.members[1].role, undefined);
});

test("owners and organizers may organize; members may not", () => {
  const state = group();
  assert.equal(canOrganize(state, OWNER), true);
  assert.equal(canOrganize(state, ORG), true);
  assert.equal(canOrganize(state, MEMBER), false);
  assert.equal(canOrganize(state, null), false);
});

test("an organizer can edit a plan they did not make; a member cannot", () => {
  const before = group();
  const edited = structuredClone(before.plans);
  edited[0].activity = "Brunch";
  assert.equal(planEditDenied(before, edited, ORG), false);
  assert.equal(planEditDenied(before, edited, MEMBER), true);
});

test("a member can still pick an open time on someone else's plan", () => {
  const before = group();
  const picked = structuredClone(before.plans);
  picked[0].chosen = new Date(Date.now() + 86400000).toISOString();
  picked[0].chosenBy = "m-member";
  assert.equal(planEditDenied(before, picked, MEMBER), false);
});

test("groups from before roles keep their permissions: no owner means any signed-in member manages, and nobody gets a role for free", () => {
  const legacy = normalizeWorkspaceState({
    name: "Old",
    members: [{ id: "a", name: "A", userId: "u-a" }, { id: "b", name: "B", userId: "u-b" }],
    plans: [{ id: "p", activity: "Walk", createdBy: "a", chosen: null }],
  });
  assert.equal(legacy.members.every((member) => member.role === undefined), true);
  assert.equal(canOrganize(legacy, "u-b"), true, "same as canManage today for a group with no owner");
  assert.equal(canOrganize(legacy, "u-stranger"), false);
});

test("an owned group's existing members keep exactly what they had: vote and suggest, not edit others' plans", () => {
  const state = group();
  const edited = structuredClone(state.plans);
  edited[0].activity = "Brunch";
  assert.equal(planEditDenied(state, edited, MEMBER), true);
  assert.equal(state.members.find((member) => member.userId === MEMBER).role, undefined);
});
