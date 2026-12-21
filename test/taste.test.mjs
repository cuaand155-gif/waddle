import test from "node:test";
import assert from "node:assert/strict";
import {
  blend,
  groupScore,
  hardRuleFailure,
  matchLabel,
  normalizeProfile,
  recommend,
  scorePlace,
  updateFairness,
} from "../lib/taste.js";
import { AREAS, SAMPLE_PLACES } from "../lib/sample-places.js";

const place = (overrides = {}) => ({
  id: "p1",
  name: "Test Place",
  cuisine: "thai",
  cuisines: ["thai"],
  price: 2,
  vibes: ["cozy"],
  diet: ["vegetarian"],
  lat: AREAS.kensington.lat,
  lng: AREAS.kensington.lng,
  ...overrides,
});

test("normalizeProfile drops unknown values and clamps", () => {
  const p = normalizeProfile({
    name: "  Jo  ",
    diet: ["vegan", "keto"],
    budget: 9,
    maxKm: -3,
    cuisines: { Thai: 2, sushi: 7, pizza: 0, greek: -1 },
    vibes: ["cozy", "rooftop"],
    secret: "x",
  });
  assert.equal(p.name, "Jo");
  assert.deepEqual(p.diet, ["vegan"]);
  assert.equal(p.budget, 4);
  assert.equal(p.maxKm, null);
  assert.deepEqual(p.cuisines, { thai: 2, greek: -1 });
  assert.deepEqual(p.vibes, ["cozy"]);
  assert.equal(p.known, true);
  assert.equal("secret" in p, false);
});

test("a profile with no tastes is unknown and scores neutral", () => {
  const p = normalizeProfile({ name: "Sam", diet: ["halal"] });
  assert.equal(p.known, false);
  assert.equal(scorePlace(p, place()).score, 55);
});

test("hard rules: diet, budget and distance each filter", () => {
  const areas = AREAS;
  assert.equal(hardRuleFailure(normalizeProfile({ diet: ["halal"] }), place(), areas), "diet");
  assert.equal(hardRuleFailure(normalizeProfile({ budget: 1 }), place(), areas), "budget");
  const far = normalizeProfile({ area: "scarborough", maxKm: 5 });
  assert.equal(hardRuleFailure(far, place(), areas), "distance");
  const near = normalizeProfile({ area: "kensington", maxKm: 5 });
  assert.equal(hardRuleFailure(near, place(), areas), null);
});

test("loved cuisine scores above a disliked one", () => {
  const p = normalizeProfile({ cuisines: { thai: 2, greek: -1 } });
  const loved = scorePlace(p, place());
  const disliked = scorePlace(p, place({ cuisine: "greek", cuisines: ["greek"] }));
  assert.ok(loved.score > disliked.score + 40);
  assert.match(loved.reasons.join(" "), /you love thai/);
});

test("recommend never returns a place that breaks a hard rule", () => {
  const me = { name: "Me", diet: ["vegan"], budget: 2, cuisines: { mexican: 2 } };
  const picks = recommend(me, SAMPLE_PLACES, { areas: AREAS, limit: 50 });
  assert.ok(picks.length > 0);
  for (const pick of picks) {
    assert.ok(pick.place.diet.includes("vegan"));
    assert.ok(pick.place.price <= 2);
  }
  assert.equal(picks[0].place.cuisine, "mexican");
});

test("groupScore weighs the unhappiest person", () => {
  assert.equal(groupScore([90, 90, 90]), 90);
  // Average 70, lowest 30: one unhappy person drags the blend down.
  assert.equal(groupScore([90, 90, 30]), 50);
  assert.ok(groupScore([70, 70, 70]) > groupScore([100, 100, 20]));
});

test("blend filters by everyone's rules without saying whose", () => {
  const members = [
    { id: "a", name: "Ana", diet: ["halal"], cuisines: { indian: 2 } },
    { id: "b", name: "Ben", budget: 2, cuisines: { thai: 2 } },
    { id: "c", name: "Cy", cuisines: { "middle eastern": 1 } },
  ];
  const result = blend(members, SAMPLE_PLACES, { areas: AREAS });
  assert.ok(result.shortlist.length > 0);
  assert.ok(result.filtered > 0);
  for (const entry of result.shortlist) {
    assert.ok(entry.place.diet.includes("halal"));
    assert.ok(entry.place.price <= 2);
    assert.equal(entry.members.length, 3);
    for (const m of entry.members) {
      assert.equal("score" in m, false, "numbers never leave the blend");
      assert.ok(["loves it", "good", "fine", "so-so", "unknown"].includes(m.label));
    }
    assert.doesNotMatch(entry.why, /halal|budget|diet/i);
  }
});

test("blend keeps the shortlist diverse", () => {
  const members = [{ id: "a", name: "Ana", cuisines: { italian: 2 } }];
  const { shortlist } = blend(members, SAMPLE_PLACES, { areas: AREAS, limit: 6, maxPerCuisine: 2 });
  const counts = {};
  for (const s of shortlist) counts[s.place.cuisine] = (counts[s.place.cuisine] ?? 0) + 1;
  assert.ok(Object.values(counts).every((n) => n <= 2));
  assert.equal(shortlist.length, 6);
});

test("blend marks guests with no profile as unknown", () => {
  const result = blend([{ id: "a", name: "Ana", cuisines: { thai: 2 } }, { name: "Guest Sam" }], SAMPLE_PLACES, { areas: AREAS });
  assert.deepEqual(result.unknown, ["Guest Sam"]);
  assert.equal(result.shortlist[0].members[1].label, "unknown");
});

test("fairness boost lifts the person who lost last time", () => {
  const members = [
    { id: "a", name: "Ana", cuisines: { japanese: 2 } },
    { id: "b", name: "Ben", cuisines: { mexican: 2 } },
  ];
  const before = blend(members, SAMPLE_PLACES, { areas: AREAS });
  const after = blend(members, SAMPLE_PLACES, { areas: AREAS, fairness: { b: 10 } });
  const rank = (list, cuisine) => {
    const i = list.shortlist.findIndex((s) => s.place.cuisine === cuisine);
    return i === -1 ? Infinity : i;
  };
  assert.ok(rank(after, "mexican") <= rank(before, "mexican"));
  assert.ok(rank(after, "mexican") < Infinity);
});

test("updateFairness boosts unhappy members and decays old boosts", () => {
  const shortlist = [{ place: { id: "x" }, members: [{ id: "a", label: "loves it" }, { id: "b", label: "so-so" }] }];
  const next = updateFairness({ c: 8, d: 1 }, [], shortlist, "x");
  assert.deepEqual(next, { c: 4, b: 4 });
});

test("matchLabel bands", () => {
  assert.equal(matchLabel(95), "loves it");
  assert.equal(matchLabel(70), "good");
  assert.equal(matchLabel(50), "fine");
  assert.equal(matchLabel(10), "so-so");
});

test("sample places are well formed", () => {
  const ids = new Set();
  for (const p of SAMPLE_PLACES) {
    assert.ok(AREAS[p.area], p.name);
    assert.ok(p.price >= 1 && p.price <= 4);
    assert.ok(!ids.has(p.id));
    ids.add(p.id);
  }
});
