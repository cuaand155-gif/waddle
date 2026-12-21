// Several plans per group: the list itself, and how guests, the bell, push
// reminders and link previews pick the right plan.
import test from "node:test";
import assert from "node:assert/strict";
import { LIMITS, normalizeWorkspaceState } from "../lib/planner.js";
import { findPlan, orderPlans } from "../lib/hangout.js";
import { addGuest, applyGuestUpdate, guestUpdateFrom, guestView as guestViewOf, hashToken, newGuestToken } from "../lib/guests.js";
import { membersWithoutVote, notificationsFor } from "../lib/notifications.js";
import { dueReminders } from "../api/cron.js";
import { previewFor } from "../api/_preview.js";

const NOW = new Date("2026-10-05T12:00:00Z");
const at = (hours) => new Date(NOW.getTime() + hours * 3600e3).toISOString();
const members = [
  { id: "m_ada", name: "Ada Lovelace", userId: "user-ada" },
  { id: "m_bo", name: "Bo Kim", userId: "user-bo" },
];

test("an older group's single plan becomes the first of its plans, with an id", () => {
  const state = normalizeWorkspaceState({ members, plan: { activity: "Dinner" } });
  assert.equal(state.plans.length, 1);
  assert.equal(state.plans[0].activity, "Dinner");
  assert.equal(state.plans[0].id, "plan_legacy", "the same id every time it's read");
  assert.equal("plan" in state, false);
  assert.equal(normalizeWorkspaceState(state).plans[0].id, "plan_legacy");
});

test("plans keep their order, lose duplicates and junk, and finished ones make room first", () => {
  const state = normalizeWorkspaceState({ members, plans: [{ id: "a", activity: "A" }, { id: "a", activity: "A again" }, { activity: "" }, null, { id: "b", activity: "B" }] });
  assert.deepEqual(state.plans.map((plan) => plan.id), ["a", "b"]);
  const finished = Array.from({ length: LIMITS.plans }, (_, index) => ({ id: `old${index}`, activity: `Old ${index}`, chosen: "2026-01-01T12:00:00Z" }));
  const soon = new Date(Date.now() + 48 * 3600e3).toISOString();
  const full = normalizeWorkspaceState({ members, plans: [...finished, { id: "next", activity: "Next", chosen: soon }, { id: "open", activity: "Open" }] });
  assert.equal(full.plans.length, LIMITS.plans);
  assert.ok(full.plans.some((plan) => plan.id === "next") && full.plans.some((plan) => plan.id === "open"), "plans still going are kept");
});

test("plans are listed soonest first, then the ones still deciding, then the ones that are over", () => {
  const plans = [
    { id: "past", activity: "Past", chosen: at(-48), chosenEnd: at(-46) },
    { id: "older-open", activity: "Open", createdAt: at(-10) },
    { id: "later", activity: "Later", chosen: at(72) },
    { id: "newer-open", activity: "Open", createdAt: at(-1) },
    { id: "soon", activity: "Soon", chosen: at(5) },
  ];
  assert.deepEqual(orderPlans(plans, NOW).map((plan) => plan.id), ["soon", "later", "newer-open", "older-open", "past"]);
  assert.equal(findPlan(plans, "later", NOW).id, "later");
  assert.equal(findPlan(plans, "gone", NOW).id, "soon", "an unknown id falls back to the next plan");
  assert.equal(findPlan([], "x", NOW), null);
});

test("a guest's votes, RSVP and comments land on the plan they were for", async () => {
  const base = normalizeWorkspaceState({
    members,
    plans: [
      { id: "dinner", activity: "Dinner", timeVotes: { [at(30)]: ["m_ada"] } },
      { id: "trip", activity: "Trip", chosen: at(48), chosenEnd: at(52) },
    ],
  });
  const { state, memberId } = addGuest(base, { name: "Casey", hash: await hashToken(newGuestToken()) });
  const edited = structuredClone(state);
  edited.plans[0].timeVotes[at(30)].push(memberId);
  edited.plans[1].rsvp = { at: at(48), answers: { [memberId]: "yes" } };
  edited.plans[1].comments = [{ id: "c1", memberId, text: "See you there", at: NOW.toISOString() }];
  const update = guestUpdateFrom(normalizeWorkspaceState(edited), memberId, NOW, state);
  assert.deepEqual(update.plans.map((entry) => entry.planId), ["dinner", "trip"]);
  const next = applyGuestUpdate(state, memberId, update, NOW).state;
  assert.deepEqual(next.plans[0].timeVotes[at(30)], ["m_ada", memberId]);
  assert.equal(next.plans[0].rsvp, undefined);
  assert.equal(next.plans[1].rsvp.answers[memberId], "yes");
  assert.deepEqual(next.plans[1].comments.map((comment) => comment.text), ["See you there"]);
  assert.equal(next.plans[0].comments, undefined, "not copied onto the other plan");
  // A plan the guest never saw (removed since) is ignored.
  const stale = applyGuestUpdate(state, memberId, { plans: [{ planId: "gone", timeVotes: [at(30)] }] }, NOW).state;
  assert.deepEqual(stale.plans, state.plans);
});

test("the bell and push reminders cover every plan; who hasn't voted is per plan", () => {
  const state = normalizeWorkspaceState({
    members,
    plans: [
      { id: "dinner", activity: "Dinner", createdBy: "m_bo", timeVotes: { [at(30)]: ["m_bo"] } },
      { id: "coffee", activity: "Coffee", createdBy: "m_bo", chosen: at(0.5), chosenEnd: at(1.5), chosenBy: "m_bo" },
      { id: "movie", activity: "Movie", createdBy: "m_bo", chosen: new Date(NOW.getTime() + 40 * 60e3).toISOString(), chosenBy: "m_bo" },
    ],
  });
  const items = notificationsFor({ state, memberId: "m_ada", now: NOW });
  assert.ok(items.some((item) => item.kind === "vote" && item.planId === "dinner"));
  assert.deepEqual(items.filter((item) => item.kind === "soon").map((item) => item.planId).sort(), ["coffee", "movie"]);
  assert.deepEqual(membersWithoutVote(state, state.plans[0]).map((member) => member.id), ["m_ada"]);
  const due = dueReminders([{ slug: "team", state }], NOW);
  assert.deepEqual(due.map((item) => item.plan.id).sort(), ["coffee", "movie"]);
});

test("a plan link's preview is about the plan it names", () => {
  const trip = new Date(Date.now() + 48 * 3600e3).toISOString();
  const state = normalizeWorkspaceState({ name: "Book club", plans: [{ id: "dinner", activity: "Dinner" }, { id: "trip", activity: "Ski trip", chosen: trip }] });
  assert.equal(previewFor(state, { kind: "p", planId: "trip" }).title, "Ski trip · RSVP");
  assert.equal(previewFor(state, { kind: "p", planId: "dinner" }).title, "Dinner · vote on a time");
  assert.equal(previewFor(state, { kind: "p" }).title, "Ski trip · RSVP", "no id: the next plan coming up");
});

/* "Do it again": a plan with a cadence opens its next round once it has happened. */

import { rollOverPlan } from "../lib/hangout.js";

test("a monthly 'do it again' plan opens its next round after it happens, around a month later", () => {
  const plan = {
    id: "plan_dinner",
    activity: "Dinner",
    audience: "Crew",
    timing: "range",
    start: "2026-11-14",
    end: "2026-11-14",
    cadence: "monthly",
    chosen: "2026-11-14T23:00:00.000Z",
    chosenEnd: "2026-11-15T01:00:00.000Z",
    chosenBy: "m1",
    timeZone: "America/Toronto",
    timeVotes: { "2026-11-14T23:00:00.000Z": ["m1"] },
    rsvp: { at: "2026-11-14T23:00:00.000Z", answers: { m1: "yes" } },
    comments: [{ id: "c1", memberId: "m1", text: "so good", at: "2026-11-15T02:00:00.000Z" }],
  };
  const before = rollOverPlan(plan, new Date("2026-11-14T23:30:00Z"));
  assert.equal(before, plan, "not over yet: unchanged");

  const next = rollOverPlan(plan, new Date("2026-11-20T12:00:00Z"));
  assert.equal(next.chosen, undefined);
  assert.equal(next.timeVotes, undefined);
  assert.equal(next.rsvp, undefined);
  assert.equal(next.timing, "range");
  assert.equal(next.start, "2026-12-09");
  assert.equal(next.end, "2026-12-19");
  assert.equal(next.round, 2);
  assert.equal(next.lastDoneAt, "2026-11-14T23:00:00.000Z");
  assert.equal(next.comments.length, 1, "the conversation stays");
  assert.equal(next.id, "plan_dinner");

  // Opened late: the window never starts before tomorrow.
  const late = rollOverPlan(plan, new Date("2026-12-18T12:00:00Z"));
  assert.equal(late.start, "2026-12-19");
  assert.equal(late.end, "2026-12-21");
});

test("weekly 'do it again', fixed repeats and plain plans", () => {
  const weekly = { id: "p", activity: "Run", cadence: "weekly", chosen: "2026-11-02T12:00:00.000Z", timeZone: "UTC" };
  const next = rollOverPlan(weekly, new Date("2026-11-03T00:00:00Z"));
  assert.deepEqual([next.start, next.end], ["2026-11-07", "2026-11-11"]);
  const fixed = { ...weekly, repeat: "weekly" };
  assert.equal(rollOverPlan(fixed, new Date("2026-11-03T00:00:00Z")), fixed, "a fixed weekly time just moves to next week");
  const once = { ...weekly, cadence: undefined };
  assert.equal(rollOverPlan(once, new Date("2026-11-03T00:00:00Z")), once);
});

test("saving a group rolls 'do it again' plans over, and guests see the round", () => {
  const past = new Date(Date.now() - 3 * 86400000);
  const state = normalizeWorkspaceState({
    members: [{ id: "m1", name: "Ada" }],
    plans: [{ id: "plan_a", activity: "Games", cadence: "biweekly", chosen: past.toISOString(), timeZone: "UTC" }],
  });
  assert.equal(state.plans[0].round, 2);
  assert.equal(state.plans[0].chosen, undefined);
  assert.equal(normalizeWorkspaceState(state).plans[0].round, 2, "normalizing again doesn't roll it twice");
  const view = guestViewOf(state);
  assert.equal(view.plans[0].cadence, "biweekly");
  assert.equal(view.plans[0].round, 2);
  // A cadence only makes sense without a fixed repeat.
  assert.equal(normalizeWorkspaceState({ plans: [{ activity: "X", cadence: "weekly", repeat: "weekly" }] }).plans[0].cadence, undefined);
});
