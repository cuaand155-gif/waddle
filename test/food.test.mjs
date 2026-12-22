import test from "node:test";
import assert from "node:assert/strict";
import { addFoodPicks, foodBlendId, foodPicksFromRows, foodPicksFromShortlist, groupPickCall, groupShortlistCall, linkedPlacesCall, setFoodBlend } from "../lib/food.js";
import { normalizePlaces, pickPlace } from "../lib/places.js";
import { normalizeWorkspaceState } from "../lib/planner.js";

const BLEND = "9d2f6b1e-1c2a-4b7e-9f10-aaaaaaaaaaaa";

test("linked places call asks Tablemate as Waddle, with the caller's own token only", () => {
  const call = linkedPlacesCall({ supabaseUrl: "https://x.supabase.co", anonKey: "pub", accessToken: "tok" });
  assert.equal(call.url, "https://x.supabase.co/rest/v1/rpc/linked_places");
  assert.equal(call.init.headers["x-app"], "waddle");
  assert.equal(call.init.headers["accept-profile"], "tablemate");
  assert.equal(call.init.headers.authorization, "Bearer tok");
});

test("group shortlist and pick calls go to the blend function with the member's token", () => {
  const short = groupShortlistCall({ functionsUrl: "https://x/functions/v1", anonKey: "pub", accessToken: "tok", blendId: BLEND });
  assert.equal(short.url, "https://x/functions/v1/tablemate-blend");
  assert.deepEqual(JSON.parse(short.init.body), { blendId: BLEND, action: "shortlist" });
  const pick = groupPickCall({ functionsUrl: "https://x/functions/v1", anonKey: "pub", accessToken: "tok", blendId: BLEND, tablematePlaceId: "ov-abc123" });
  assert.deepEqual(JSON.parse(pick.init.body), { blendId: BLEND, action: "pick", placeId: "ov-abc123" });
});

test("only the minimum comes in: name, address and a well-formed Tablemate id", () => {
  const picks = foodPicksFromRows([
    { id: "ov-abc", name: "  Noodle   House ", address: "1 King St", cuisines: ["ramen"], rating: 5 },
    { id: "bad id; drop table", name: "Other" },
    { id: "ov-x", name: "noodle house" },
    { name: "" },
  ]);
  assert.deepEqual(picks, [
    { name: "Noodle House", address: "1 King St", externalId: "ov-abc", source: "tablemate" },
    { name: "Other", address: "", externalId: "", source: "tablemate" },
  ]);
});

test("a shortlist answer becomes place picks", () => {
  const picks = foodPicksFromShortlist({ shortlist: [{ place: { id: "sample-1", name: "Dumpling Bar", address: "2 Queen" } }, { nope: true }] });
  assert.equal(picks.length, 1);
  assert.equal(picks[0].externalId, "sample-1");
});

test("picks join the plan's places, keep their Tablemate fields, and can be picked as the location", () => {
  const picks = foodPicksFromRows([{ id: "ov-abc", name: "Noodle House", address: "1 King St" }]);
  const places = addFoodPicks([], picks, "m1");
  assert.equal(places.length, 1);
  assert.equal(places[0].source, "tablemate");
  assert.equal(places[0].externalId, "ov-abc");
  assert.deepEqual(places[0].voters, ["m1"]);
  // Another person adding the same name adds a vote, not a second place.
  const again = addFoodPicks(places, picks, "m2");
  assert.equal(again.length, 1);
  assert.deepEqual(again[0].voters, ["m1", "m2"]);
  const plan = pickPlace({ activity: "Dinner", places: again }, again[0].id);
  assert.equal(plan.location, "Noodle House");
});

test("Tablemate fields survive a save and only from Tablemate", () => {
  const members = new Set(["m1"]);
  const [stored] = normalizePlaces([{ id: "p1", name: "Noodle House", address: "1 King St", source: "tablemate", externalId: "ov-abc", voters: ["m1"], addedBy: "m1" }], members);
  assert.equal(stored.address, "1 King St");
  assert.equal(stored.externalId, "ov-abc");
  const [other] = normalizePlaces([{ id: "p2", name: "Typed by hand", source: "elsewhere", externalId: "x", voters: [] }], members);
  assert.equal(other.source, undefined);
  assert.equal(other.externalId, undefined);
});

test("a plan keeps its Tablemate blend id only when it is a real id", () => {
  assert.equal(foodBlendId(BLEND.toUpperCase()), BLEND);
  assert.equal(foodBlendId("'; drop"), "");
  assert.equal(setFoodBlend({ activity: "x" }, BLEND).foodBlendId, BLEND);
  assert.equal("foodBlendId" in setFoodBlend({ activity: "x", foodBlendId: BLEND }, ""), false);
});

test("a saved plan keeps its bill and blend id, and drops a bill from a stranger", () => {
  const state = normalizeWorkspaceState({
    members: [{ id: "m1", name: "Ann" }, { id: "m2", name: "Ben" }],
    plans: [{
      id: "pl1", activity: "Dinner", foodBlendId: BLEND,
      bill: { paidBy: "m1", items: [{ id: "i", name: "Pizza", cents: 3000, sharedBy: ["m1", "m2"] }] },
    }, {
      id: "pl2", activity: "Lunch",
      bill: { paidBy: "stranger", items: [{ id: "i", name: "x", cents: 500, sharedBy: ["stranger"] }] },
    }],
  });
  const first = state.plans.find((plan) => plan.id === "pl1");
  assert.equal(first.foodBlendId, BLEND);
  assert.equal(first.bill.items[0].cents, 3000);
  assert.equal(state.plans.find((plan) => plan.id === "pl2").bill, undefined);
});
