// Accepting a Tablemate group pick into a Waddle plan (links/tablemate-waddle.md, "Receiver rules").
// The reader (lib/winner-handoff.js) checks the hand-off. This file only does the step after it:
// the plan's owner taps Accept, and then the place is added and picked. A time is never set here.
// Dependency-free, so the browser and the tests use the same rules.

import { addFoodPicks, FOOD_SOURCE, foodPicksFromRows } from "./food.js";
import { pickPlace } from "./places.js";

/**
 * The place a received winner would add, or null when it cannot be used.
 * Only the place name and a valid Tablemate id come through; the counts are for the card only.
 */
export function winnerPlaceRow(handoff) {
  if (!handoff || typeof handoff.placeName !== "string" || !handoff.placeName.trim()) return null;
  const [pick] = foodPicksFromRows([{ id: handoff.placeId, name: handoff.placeName }]);
  return pick || { name: handoff.placeName.trim(), externalId: "" };
}

/** The short line the Accept card shows: what Tablemate sent, with the counts it sent. */
export function winnerCardText(handoff) {
  const who = handoff.decidedBy === "owner" ? "The group owner picked" : "The top vote picked";
  return `${who} ${handoff.placeName}. ${handoff.yes} of ${handoff.going} going said yes. Accept it as the plan's place?`;
}

/**
 * Accepts the pick. Only the plan's owner can accept; anyone else gets the plan back with an error.
 * Returns { plan, error }. The plan's time, RSVPs and votes are not changed.
 */
export function acceptWinner(plan, handoff, { memberId, isOwner }) {
  if (!isOwner) return { plan, error: "Only the plan's owner can accept a Tablemate pick." };
  const row = winnerPlaceRow(handoff);
  if (!row) return { plan, error: "That pick has no place name." };
  const places = addFoodPicks(plan.places || [], [row], memberId);
  const added = places.find((place) => place.name.toLowerCase() === row.name.toLowerCase());
  if (!added) return { plan, error: "The plan has no room for another place." };
  const tagged = places.map((place) => (place.id === added.id ? { ...place, source: FOOD_SOURCE } : place));
  return { plan: pickPlace({ ...plan, places: tagged }, added.id), error: "" };
}
