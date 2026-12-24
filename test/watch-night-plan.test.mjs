import test from "node:test";
import assert from "node:assert/strict";
import { planFromWatchNight } from "../lib/watch-night-plan.js";

const night = { date: "2026-12-31", time: "19:30", ideas: [{ name: "Alien", year: 1979, votes: 3 }, { name: "Heat", year: null, votes: 0 }] };

test("the night becomes a plan with the time picked and films as place options", () => {
  const plan = planFromWatchNight(night, { id: "plan_1", memberId: "m1", audience: "Home", timeZone: "America/Toronto", now: new Date("2026-12-24T12:00:00Z") });
  assert.equal(plan.activity, "Movie night");
  assert.equal(plan.source, "closing-credits");
  assert.equal(plan.chosen, new Date("2026-12-31T19:30:00").toISOString());
  assert.equal(new Date(plan.chosenEnd) - new Date(plan.chosen), 2 * 60 * 60 * 1000);
  assert.deepEqual(plan.places.map((place) => place.name), ["Alien (1979)", "Heat"]);
  assert.deepEqual(plan.places[0].voters, ["m1"]);
});

test("a night with no films still makes a plan, with no place options", () => {
  const plan = planFromWatchNight({ ...night, ideas: [] }, { id: "p", memberId: "m1" });
  assert.deepEqual(plan.places, []);
});

test("a bad date gives no plan", () => {
  assert.equal(planFromWatchNight({ ...night, date: "nope" }, { id: "p", memberId: "m1" }), null);
});
