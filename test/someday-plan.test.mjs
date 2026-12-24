import test from "node:test";
import assert from "node:assert/strict";
import { linkSomedayPlan, planFromSomeday } from "../lib/someday-plan.js";
import { addSomeday, archiveSomeday } from "../lib/someday.js";

const base = () => addSomeday([], { id: "someday_1", title: "Ramen crawl", memberId: "m1", now: "2026-12-24T12:00:00.000Z" }).list;

test("an idea makes its plan once: the second press opens the same plan", () => {
  const first = linkSomedayPlan(base(), "someday_1", "plan_a");
  assert.equal(first.created, true);
  assert.equal(first.planId, "plan_a");
  assert.equal(first.list[0].planId, "plan_a");
  const second = linkSomedayPlan(first.list, "someday_1", "plan_b");
  assert.equal(second.created, false);
  assert.equal(second.planId, "plan_a");
  assert.equal(second.list[0].planId, "plan_a");
});

test("an archived idea can't make a plan", () => {
  const list = archiveSomeday(base(), "someday_1", { memberId: "m1", ownerId: "m1" }).list ?? archiveSomeday(base(), "someday_1", { memberId: "m1", ownerId: "m1" });
  const result = linkSomedayPlan(list, "someday_1", "plan_x");
  assert.equal(result.created, false);
  assert.match(result.error, /archived/);
});

test("a missing idea gives an error, not a plan", () => {
  const result = linkSomedayPlan(base(), "nope", "plan_x");
  assert.equal(result.planId, "");
  assert.match(result.error, /gone/);
});

test("the plan starts from the idea's title and points back to it", () => {
  const plan = planFromSomeday(base()[0], { id: "plan_a", memberId: "m1", audience: "Home", now: new Date("2026-12-24T12:00:00Z") });
  assert.equal(plan.activity, "Ramen crawl");
  assert.equal(plan.somedayId, "someday_1");
  assert.equal(plan.timing, "week");
});
