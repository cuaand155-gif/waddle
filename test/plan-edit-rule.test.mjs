import test from "node:test";
import assert from "node:assert/strict";
import { planEditDenied } from "../api/workspace.js";

const ALEXI = "user-alexi";
const SAM = "user-sam";
const stored = {
  ownerId: ALEXI,
  members: [
    { id: "m_alexi", name: "Alexi", userId: ALEXI },
    { id: "m_sam", name: "Sam", userId: SAM },
  ],
  plans: [
    { id: "plan_sam", activity: "Ramen", location: "Kinton", timing: "week", createdBy: "m_sam", rsvp: {}, timeVotes: {} },
    { id: "plan_alexi", activity: "Dinner", location: "Luma", timing: "month", createdBy: "m_alexi" },
  ],
};
const copy = (plans) => plans.map((plan) => JSON.parse(JSON.stringify(plan)));

test("a member can't change a plan's shared fields, or drop someone else's plan", () => {
  const renamed = copy(stored.plans);
  renamed[1].activity = "Sushi";
  assert.equal(planEditDenied(stored, renamed, SAM), true, "Sam renames Alexi's plan");
  const dropped = copy(stored.plans).filter((plan) => plan.id !== "plan_alexi");
  assert.equal(planEditDenied(stored, dropped, SAM), true, "Sam removes Alexi's plan");
  const moved = copy(stored.plans);
  moved[1].location = "Elsewhere";
  assert.equal(planEditDenied(stored, moved, SAM), true, "Sam moves Alexi's plan");
});

test("a member can still answer on someone else's plan, and edit their own", () => {
  const voted = copy(stored.plans);
  voted[1].timeVotes = { "2026-12-30T18:00:00.000Z": ["m_sam"] };
  voted[1].rsvp = { at: "2026-12-30T18:00:00.000Z", answers: { m_sam: "yes" } };
  voted[1].comments = [{ id: "c1", memberId: "m_sam", text: "Count me in" }];
  assert.equal(planEditDenied(stored, voted, SAM), false, "votes, RSVPs and comments are member-level");
  const own = copy(stored.plans);
  own[0].activity = "Pho";
  assert.equal(planEditDenied(stored, own, SAM), false, "Sam edits Sam's plan");
});

test("the organizer can change or remove any plan", () => {
  const dropped = copy(stored.plans).filter((plan) => plan.id !== "plan_sam");
  assert.equal(planEditDenied(stored, dropped, ALEXI), false);
  const renamed = copy(stored.plans);
  renamed[0].activity = "Ramen night";
  assert.equal(planEditDenied(stored, renamed, ALEXI), false);
});

test("someone who isn't in the group can't change plans", () => {
  const renamed = copy(stored.plans);
  renamed[0].activity = "Hijacked";
  assert.equal(planEditDenied(stored, renamed, "user-stranger"), true);
  assert.equal(planEditDenied(stored, renamed, null), false, "guest and signed-out saves are handled elsewhere");
});

test("any member may pick a time that isn't picked yet, but moving a picked time needs the maker or a manager", () => {
  const picked = copy(stored.plans);
  picked[0].chosen = "2026-12-30T18:00:00.000Z";
  picked[0].chosenBy = "m_sam";
  const pickedBefore = { ...stored, plans: picked };
  const moved = copy(pickedBefore.plans);
  moved[0].chosen = "2026-12-31T18:00:00.000Z";
  assert.equal(planEditDenied(pickedBefore, moved, ALEXI), false, "manager moves it");
  const alexiPlan = copy(stored.plans);
  alexiPlan[1].chosen = "2026-12-30T18:00:00.000Z";
  const alexiBefore = { ...stored, plans: alexiPlan };
  const sammoved = copy(alexiBefore.plans);
  sammoved[1].chosen = "2026-12-31T18:00:00.000Z";
  assert.equal(planEditDenied(alexiBefore, sammoved, SAM), true, "Sam can't move Alexi's picked time");
  const picks = copy(stored.plans);
  picks[1].chosen = "2026-12-30T18:00:00.000Z";
  assert.equal(planEditDenied(stored, picks, SAM), false, "Sam picks the open time on Alexi's plan");
});

test("a member's save with no plans, or a plan with a shared field left out, is refused", () => {
  assert.equal(planEditDenied(stored, [], SAM), true, "an empty list would wipe Alexi's plan");
  const leftOut = copy(stored.plans);
  delete leftOut[1].location;
  assert.equal(planEditDenied(stored, leftOut, SAM), true, "omitting location from Alexi's plan is a change");
  const own = copy(stored.plans).filter((plan) => plan.id === "plan_sam");
  assert.equal(planEditDenied(stored, own, SAM), true, "dropping Alexi's plan from a list that keeps Sam's is refused");
});

test("a member's answer on someone else's plan is never refused", () => {
  const answered = copy(stored.plans);
  answered[1].rsvp = { at: "2026-12-30T18:00:00.000Z", answers: { m_sam: "maybe" } };
  assert.equal(planEditDenied(stored, answered, SAM), false, "a member's RSVP only changes member-level fields");
  const emptyish = { ...stored, plans: [{ ...stored.plans[1], location: "", quorum: 0 }] };
  assert.equal(planEditDenied(emptyish, [{ ...emptyish.plans[0], location: "", quorum: 0 }], SAM), false, "empty and zero values count as unchanged");
});
