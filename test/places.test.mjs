// Place voting, the combined pick and decide-by (PRD #6, #7, #8).
import test from "node:test";
import assert from "node:assert/strict";
import {
  addPlace, combinedPick, decisionOverdue, mergeMemberPlaces, normalizeDecideBy, normalizePlaces, pickPlace, placeUrl, removePlace, suggestBestPlace, togglePlaceVote,
} from "../lib/places.js";
import { normalizeWorkspaceState } from "../lib/planner.js";
import { applyGuestUpdate, guestUpdateFrom, guestView } from "../lib/guests.js";
import { rollOverPlan } from "../lib/hangout.js";
import { dueDecisions } from "../api/cron.js";

const group = (plan = {}) =>
  normalizeWorkspaceState({
    name: "Crew",
    ownerId: "u_alexi",
    members: [
      { id: "m_alexi", name: "Alexi", userId: "u_alexi" },
      { id: "m_sam", name: "Sam", userId: "u_sam" },
      { id: "m_casey", name: "Casey", guest: true },
    ],
    plans: [{ id: "plan_1", activity: "Dinner", timing: "week", createdBy: "m_alexi", ...plan }],
  });

test("places: add, vote, dedupe by name, only the adder removes", () => {
  let places = addPlace([], { name: "Luma", url: "https://luma.example/menu", id: "p1" }, "m_alexi");
  places = addPlace(places, { name: "  luma ", id: "p2" }, "m_sam");
  assert.equal(places.length, 1, "same name just adds a vote");
  assert.deepEqual(places[0].voters, ["m_alexi", "m_sam"]);
  places = addPlace(places, { name: "Pho Tien", id: "p3" }, "m_sam");
  places = togglePlaceVote(places, "p3", "m_alexi");
  places = togglePlaceVote(places, "p1", "m_alexi");
  assert.deepEqual(places.map((place) => place.voters), [["m_sam"], ["m_sam", "m_alexi"]]);
  assert.equal(removePlace(places, "p3", "m_alexi").length, 2, "not Alexi's to remove");
  assert.equal(removePlace(places, "p3", "m_sam").length, 1);
});

test("places: links are https only and lists are capped", () => {
  assert.equal(placeUrl("javascript:alert(1)"), "");
  assert.equal(placeUrl("http://x.example"), "");
  assert.equal(placeUrl("https://user:pw@x.example"), "");
  assert.equal(placeUrl("https://x.example/a"), "https://x.example/a");
  const many = Array.from({ length: 12 }, (_, i) => ({ id: `p${i}`, name: `Spot ${i}`, voters: ["m_alexi", "ghost"] }));
  const clean = normalizePlaces(many, new Set(["m_alexi"]));
  assert.equal(clean.length, 8);
  assert.deepEqual(clean[0].voters, ["m_alexi"], "unknown voters dropped");
});

test("best place is only a suggestion: most votes, ties go to the first added", () => {
  const places = [
    { id: "a", name: "A", voters: ["m_1"] },
    { id: "b", name: "B", voters: ["m_1", "m_2"] },
    { id: "c", name: "C", voters: ["m_3", "m_4"] },
  ];
  assert.equal(suggestBestPlace(places).id, "b");
  assert.equal(suggestBestPlace(places).reason, "Tied, added first");
  assert.equal(suggestBestPlace([{ id: "a", name: "A", voters: [] }]), null);
});

test("picking a place sets the plan's location; the combined card needs a time and the place", () => {
  const state = group({ places: [{ id: "p1", name: "Luma", addedBy: "m_alexi", voters: ["m_alexi"] }] });
  let plan = pickPlace(state.plans[0], "p1");
  assert.equal(plan.location, "Luma");
  assert.equal(combinedPick(plan), null, "no time yet");
  plan = { ...plan, chosen: "2030-01-05T23:00:00.000Z", chosenEnd: "2030-01-06T01:00:00.000Z" };
  assert.deepEqual(combinedPick(plan), { start: plan.chosen, end: plan.chosenEnd, place: { name: "Luma" } });
  assert.equal(combinedPick(pickPlace(plan, null)), null, "places on the table but none picked");
  const saved = normalizeWorkspaceState({ ...state, plans: [plan] }).plans[0];
  assert.equal(saved.chosenPlace, "p1");
  assert.equal(saved.location, "Luma");
  const gone = normalizeWorkspaceState({ ...state, plans: [{ ...plan, chosenPlace: "nope" }] }).plans[0];
  assert.equal(gone.chosenPlace, undefined, "a pick of a place that isn't there is dropped");
});

test("a signed-in save changes only the caller's own votes and places", () => {
  const stored = { id: "plan_1", places: [
    { id: "p1", name: "Luma", addedBy: "m_sam", voters: ["m_sam"] },
    { id: "p2", name: "Pho", addedBy: "m_alexi", voters: ["m_alexi", "m_sam"] },
  ] };
  // Alexi's page: dropped Sam's place (not allowed), dropped Sam's vote (not allowed), voted for Luma, removed own place, added one.
  const incoming = { id: "plan_1", places: [
    { id: "p1", name: "Luma", addedBy: "m_sam", voters: ["m_alexi"] },
    { id: "p3", name: "Taco", addedBy: "m_sam", voters: ["m_alexi", "m_sam"] },
  ] };
  const merged = mergeMemberPlaces(stored, incoming, "m_alexi");
  assert.deepEqual(merged, [
    { id: "p1", name: "Luma", addedBy: "m_sam", voters: ["m_sam", "m_alexi"] },
    { id: "p3", name: "Taco", addedBy: "m_alexi", voters: ["m_alexi"] },
  ]);
  assert.deepEqual(mergeMemberPlaces(stored, { id: "plan_1" }, "m_alexi"), stored.places, "a page from before places changes nothing");
  assert.deepEqual(mergeMemberPlaces(stored, incoming, null), stored.places);
});

test("guests add, vote and remove their own places through guest actions; guests see places", () => {
  const state = group({ places: [{ id: "p1", name: "Luma", addedBy: "m_alexi", voters: ["m_alexi"] }] });
  const { state: next, votes } = applyGuestUpdate(state, "m_casey", {
    plans: [{ planId: "plan_1", places: { votes: ["p1", "p9"], add: [{ id: "p9", name: "Ramen Hut", url: "javascript:x" }], remove: ["p1"] } }],
  });
  assert.ok(votes > 0);
  const places = next.plans[0].places;
  assert.deepEqual(places.map((place) => [place.name, place.voters, place.url]), [["Luma", ["m_alexi", "m_casey"], undefined], ["Ramen Hut", ["m_casey"], undefined]]);
  assert.equal(guestView(next).plans[0].places.length, 2);

  const before = next;
  const after = { ...next, plans: [{ ...next.plans[0], places: removePlace(places, "p9", "m_casey") }] };
  const update = guestUpdateFrom(after, "m_casey", new Date(), before);
  assert.deepEqual(update.plans[0].places, { votes: ["p1"], add: [], remove: ["p9"] });
});

test("decide-by: valid days only, overdue at the end of that day in the plan's zone, never once a time is picked", () => {
  assert.equal(normalizeDecideBy("2030-02-30"), "");
  assert.equal(normalizeDecideBy("2030-02-03"), "2030-02-03");
  const plan = { decideBy: "2030-02-03", timeZone: "America/Toronto" };
  assert.equal(decisionOverdue(plan, new Date("2030-02-04T04:59:00Z")), false, "still the 3rd in Toronto");
  assert.equal(decisionOverdue(plan, new Date("2030-02-04T05:00:00Z")), true);
  assert.equal(decisionOverdue({ ...plan, chosen: "2030-02-10T00:00:00Z" }, new Date("2030-03-01T00:00:00Z")), false);
});

test("cron: one ask per overdue plan, to its organizer; nothing is picked", () => {
  const rows = [{ slug: "crew-1", state: group({ decideBy: "2030-02-03" }) }];
  const due = dueDecisions(rows, new Date("2030-02-05T00:00:00Z"));
  assert.equal(due.length, 1);
  assert.equal(due[0].userId, "u_alexi");
  assert.equal(due[0].plan.chosen, undefined);
  assert.equal(dueDecisions(rows, new Date("2030-02-02T00:00:00Z")).length, 0);
});

test("a 'do it again' round keeps the places but resets the pick and decide-by", () => {
  const plan = { id: "plan_1", activity: "Dinner", timing: "week", cadence: "monthly", chosen: "2026-01-10T23:00:00.000Z", chosenEnd: "2026-01-11T01:00:00.000Z",
    places: [{ id: "p1", name: "Luma", voters: [] }], chosenPlace: "p1", decideBy: "2026-01-05" };
  const next = rollOverPlan(plan, new Date("2026-01-12T12:00:00Z"));
  assert.equal(next.places.length, 1);
  assert.equal(next.chosenPlace, undefined);
  assert.equal(next.decideBy, undefined);
});
