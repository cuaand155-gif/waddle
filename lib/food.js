// Food ideas from Tablemate for a Waddle plan (places in lib/places.js).
//
// Two kinds of pull, both opt-in and read-only on Tablemate's side:
//
//   1. Your own places. Tablemate's link "tablemate -> waddle : places" (core.link_scopes)
//      must be on for you. The rpc `tablemate.linked_places` then returns only the places
//      you loved or want to go (name, address, Tablemate id). Nothing else leaves Tablemate.
//   2. Group picks. A Tablemate "Eat together" blend that the plan points at. Its shortlist
//      is read with the signed-in member's own token (tablemate-blend, action "shortlist").
//      Picking one also tells Tablemate (action "pick"), which only the blend's owner can do.
//
// Whatever is picked is copied into the plan's places as a normal place option, with its
// source and Tablemate id, and `pickPlace` then makes it the plan's location. So the rest of
// Waddle (card, calendar files, reminders) keeps working unchanged. These builders make requests
// and read answers; the caller does the fetch, so the rules can be tested without a network.

import { addPlace, placeId, PLACE_LIMITS, pickPlace } from "./places.js";

export const FOOD_SOURCE = "tablemate";
export const FOOD_LIMITS = { picks: 12, address: 80, externalId: 90 };

const text = (value, max) => (typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "");
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Tablemate place ids look like ov-… or sample-…; anything else is not ours to store. */
const tablemateId = (value) => (typeof value === "string" && /^(ov|sample)-[A-Za-z0-9-]{1,80}$/.test(value) ? value : "");

/** The Tablemate blend id a plan points at, or "" (a plan can point at one blend). */
export function foodBlendId(value) {
  return typeof value === "string" && UUID.test(value) ? value.toLowerCase() : "";
}

function blendRequest({ functionsUrl, anonKey, accessToken, body }) {
  return {
    url: `${functionsUrl}/tablemate-blend`,
    init: {
      method: "POST",
      headers: { apikey: anonKey, authorization: `Bearer ${accessToken}`, "content-type": "application/json" },
      body: JSON.stringify(body),
    },
  };
}

/** Request for the signed-in user's own Tablemate places (only when their link is on). */
export function linkedPlacesCall({ supabaseUrl, anonKey, accessToken }) {
  return {
    url: `${supabaseUrl}/rest/v1/rpc/linked_places`,
    init: {
      method: "POST",
      headers: {
        apikey: anonKey,
        authorization: `Bearer ${accessToken}`,
        "content-type": "application/json",
        "accept-profile": "tablemate",
        "content-profile": "tablemate",
        // Tablemate's link check reads this header: the caller is Waddle.
        "x-app": "waddle",
      },
      body: "{}",
    },
  };
}

/** Request for a Tablemate group shortlist (read only). */
export function groupShortlistCall({ functionsUrl, anonKey, accessToken, blendId }) {
  return blendRequest({ functionsUrl, anonKey, accessToken, body: { blendId, action: "shortlist" } });
}

/** Tells Tablemate which place the group picked. Only the blend's owner gets through. */
export function groupPickCall({ functionsUrl, anonKey, accessToken, blendId, tablematePlaceId }) {
  return blendRequest({ functionsUrl, anonKey, accessToken, body: { blendId, action: "pick", placeId: tablematePlaceId } });
}

/** Turns Tablemate rows ({ id, name, address }) into place picks. Bad rows are dropped. */
export function foodPicksFromRows(rows, source = FOOD_SOURCE) {
  const picks = [];
  const seen = new Set();
  for (const row of Array.isArray(rows) ? rows : []) {
    const name = text(row?.name, PLACE_LIMITS.name);
    if (!name || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    picks.push({
      name,
      address: text(row?.address, FOOD_LIMITS.address),
      externalId: tablemateId(row?.id || row?.place_id),
      source,
    });
    if (picks.length >= FOOD_LIMITS.picks) break;
  }
  return picks;
}

/** Reads a tablemate-blend shortlist answer ({ shortlist: [{ place: {id,name,address} }] }). */
export function foodPicksFromShortlist(answer) {
  const rows = (Array.isArray(answer?.shortlist) ? answer.shortlist : []).map((entry) => entry?.place).filter(Boolean);
  return foodPicksFromRows(rows);
}

/**
 * Adds picks to a plan's place options, with the usual one-vote-per-adder rule and the
 * place limit. Returns the new list. Each new place keeps its address and Tablemate id.
 */
export function addFoodPicks(places, picks, memberId) {
  let list = places || [];
  for (const pick of picks || []) {
    const id = placeId();
    const next = addPlace(list, { name: pick.name, id }, memberId);
    if (next === list) continue;
    list = next.map((place) =>
      place.id === id
        ? {
            ...place,
            source: FOOD_SOURCE,
            ...(pick.address ? { address: pick.address } : {}),
            ...(pick.externalId ? { externalId: pick.externalId } : {}),
          }
        : place,
    );
  }
  return list;
}

/** Points a plan at a Tablemate blend, or clears the pointer with "". */
export function setFoodBlend(plan, blendIdValue) {
  const id = foodBlendId(blendIdValue);
  const { foodBlendId: _old, ...rest } = plan;
  return id ? { ...rest, foodBlendId: id } : rest;
}

export { pickPlace };
