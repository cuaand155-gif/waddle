import test from "node:test";
import assert from "node:assert/strict";
import { acceptWinner, winnerCardText, winnerPlaceRow } from "../lib/winner-accept.js";

const handoff = { placeId: "ov-abc123", placeName: "Noodle House", decidedBy: "owner", yes: 3, going: 4 };
const plan = { id: "p1", title: "Dinner", places: [], chosen: null, location: "" };

test("the owner accepts: the place is added, tagged from Tablemate, and picked as the plan's place", () => {
  const { plan: next, error } = acceptWinner(plan, handoff, { memberId: "m1", isOwner: true });
  assert.equal(error, "");
  assert.equal(next.location, "Noodle House");
  assert.equal(next.chosenPlace, next.places[0].id);
  assert.equal(next.places[0].source, "tablemate");
  assert.equal(next.places[0].externalId, "ov-abc123");
});

test("accepting never sets a time or changes the RSVPs", () => {
  const timed = { ...plan, chosen: { day: "2026-12-26", start: "18:00" }, rsvps: { m2: "yes" } };
  const { plan: next } = acceptWinner(timed, handoff, { memberId: "m1", isOwner: true });
  assert.deepEqual(next.chosen, timed.chosen);
  assert.deepEqual(next.rsvps, timed.rsvps);
});

test("a member who is not the owner cannot accept, and the plan is unchanged", () => {
  const { plan: next, error } = acceptWinner(plan, handoff, { memberId: "m2", isOwner: false });
  assert.equal(next, plan);
  assert.match(error, /owner/);
});

test("a bad Tablemate id is dropped, but the name still comes through", () => {
  const row = winnerPlaceRow({ ...handoff, placeId: "bad id; drop" });
  assert.equal(row.name, "Noodle House");
  assert.equal(row.externalId, "");
});

test("the card names who picked it and the counts", () => {
  assert.equal(winnerCardText(handoff), "The group owner picked Noodle House. 3 of 4 going said yes. Accept it as the plan's place?");
  assert.match(winnerCardText({ ...handoff, decidedBy: "votes" }), /^The top vote picked/);
});
