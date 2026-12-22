// Where a plan happens: place options people add and vote on, the same way as times.
//
//   plan.places      = [{ id, name, url?, addedBy, voters: [memberId, …] }]   at most PLACE_LIMITS.perPlan
//   plan.chosenPlace = the id of the place a person picked; plan.location then
//                      holds its name, so everything that already shows a plan's
//                      place (the card, calendar files, reminders) keeps working.
//   plan.decideBy    = "YYYY-MM-DD": the day the group means to decide by. When it
//                      passes with no time picked, the organizer gets one push asking
//                      them to pick (api/cron.js). Nothing is ever picked by itself.
//
// Anyone in the group, guests included, can add a place and vote. Only the person
// who added a place can take it off again. A place here is a plan option the
// group typed in, never a place read from anyone's calendar.

import { isValidTimeZone, zonedToUtc } from "./booking.js";

export const PLACE_LIMITS = { perPlan: 8, name: 80, url: 300, perPersonPerSave: 3 };

const text = (value, max) => (typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "");

/** Only https links, so a place link can never run script or open an odd scheme. */
export function placeUrl(value) {
  const raw = text(value, PLACE_LIMITS.url);
  if (!raw) return "";
  try {
    const url = new URL(raw);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : "";
  } catch {
    return "";
  }
}

export function placeId() {
  return `place_${Math.random().toString(36).slice(2, 10)}`;
}

/** Cleans a stored list: known voters only, no duplicate ids or names, capped. */
export function normalizePlaces(list, memberIds) {
  if (!Array.isArray(list)) return [];
  const known = (id) => typeof id === "string" && id && (!memberIds || memberIds.has(id));
  const seenIds = new Set();
  const seenNames = new Set();
  const places = [];
  for (const raw of list) {
    const name = text(raw?.name, PLACE_LIMITS.name);
    const id = text(raw?.id, 40);
    if (!name || !id || seenIds.has(id) || seenNames.has(name.toLowerCase())) continue;
    seenIds.add(id);
    seenNames.add(name.toLowerCase());
    const url = placeUrl(raw?.url);
    // Tablemate picks (lib/food.js) keep their address and Tablemate id, nothing else.
    const address = text(raw?.address, 80);
    const externalId = text(raw?.externalId, 90);
    places.push({
      id,
      name,
      ...(url ? { url } : {}),
      ...(address ? { address } : {}),
      ...(raw?.source === "tablemate" ? { source: "tablemate" } : {}),
      ...(externalId && raw?.source === "tablemate" ? { externalId } : {}),
      ...(known(raw?.addedBy) ? { addedBy: raw.addedBy } : {}),
      voters: [...new Set((Array.isArray(raw?.voters) ? raw.voters : []).filter(known))],
    });
    if (places.length >= PLACE_LIMITS.perPlan) break;
  }
  return places;
}

/** Adds a place (and the adder's vote). Same name twice just adds the vote. */
export function addPlace(places, { name, url, id = placeId() }, memberId) {
  const clean = text(name, PLACE_LIMITS.name);
  const list = places || [];
  if (!clean) return list;
  const same = list.find((place) => place.name.toLowerCase() === clean.toLowerCase());
  if (same) return list.map((place) => (place === same && !place.voters.includes(memberId) ? { ...place, voters: [...place.voters, memberId] } : place));
  if (list.length >= PLACE_LIMITS.perPlan) return list;
  const link = placeUrl(url);
  return [...list, { id, name: clean, ...(link ? { url: link } : {}), addedBy: memberId, voters: [memberId] }];
}

export function togglePlaceVote(places, id, memberId) {
  return (places || []).map((place) => {
    if (place.id !== id) return place;
    const voters = place.voters.includes(memberId) ? place.voters.filter((voter) => voter !== memberId) : [...place.voters, memberId];
    return { ...place, voters };
  });
}

/** Only the person who added a place can remove it. */
export function removePlace(places, id, memberId) {
  return (places || []).filter((place) => place.id !== id || place.addedBy !== memberId);
}

/**
 * The place to suggest: most votes, then the one added first. Only a
 * suggestion: a person picks it. Null when no place has a vote.
 */
export function suggestBestPlace(places) {
  const ranked = (places || [])
    .map((place, index) => ({ place, index, votes: place.voters.length }))
    .filter((entry) => entry.votes > 0)
    .sort((a, b) => b.votes - a.votes || a.index - b.index);
  if (!ranked.length) return null;
  const [best, next] = ranked;
  const tied = Boolean(next && next.votes === best.votes);
  return { ...best.place, votes: best.votes, reason: tied ? "Tied, added first" : best.votes === 1 ? "1 vote" : `${best.votes} votes` };
}

/** Picks a place for the plan (or clears the pick with null). The plan's location follows it. */
export function pickPlace(plan, id) {
  if (!id) {
    const { chosenPlace, ...rest } = plan;
    return chosenPlace ? { ...rest, location: "" } : plan;
  }
  const place = (plan.places || []).find((entry) => entry.id === id);
  if (!place) return plan;
  return { ...plan, chosenPlace: place.id, location: place.name };
}

/** The plan's picked time and place together, for the one card to RSVP to. Null until both are picked. */
export function combinedPick(plan) {
  if (!plan?.chosen) return null;
  const place = (plan.places || []).find((entry) => entry.id === plan.chosenPlace);
  if (plan.places?.length && !place) return null;
  return { start: plan.chosen, end: plan.chosenEnd || null, place: place ? { name: place.name, ...(place.url ? { url: place.url } : {}) } : plan.location ? { name: plan.location } : null };
}

/** "YYYY-MM-DD" or "". */
export function normalizeDecideBy(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return "";
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value ? "" : value;
}

/**
 * Whether a plan's decide-by day is over with no time picked. The day counts
 * as over at the end of that day in the plan's time zone (UTC without one).
 */
export function decisionOverdue(plan, now = new Date()) {
  const day = normalizeDecideBy(plan?.decideBy);
  if (!day || plan.chosen) return false;
  const [year, month, date] = day.split("-").map(Number);
  // Midnight starting the next day, in the plan's zone.
  const next = new Date(Date.UTC(year, month - 1, date + 1));
  const zone = isValidTimeZone(plan.timeZone) ? plan.timeZone : "UTC";
  const end = zonedToUtc({ year: next.getUTCFullYear(), month: next.getUTCMonth() + 1, day: next.getUTCDate() }, zone);
  return now >= end;
}

/**
 * A workspace save from a signed-in member may change only their own votes
 * and their own places. Everyone else's places and votes stay as stored.
 */
export function mergeMemberPlaces(storedPlan, incomingPlan, callerId) {
  const stored = storedPlan?.id === incomingPlan?.id ? storedPlan?.places || [] : [];
  const incoming = incomingPlan?.places || [];
  // No caller, or a page from before places existed: everything stays as stored.
  if (!callerId || !Array.isArray(incomingPlan?.places)) return storedPlan?.id === incomingPlan?.id ? storedPlan?.places : undefined;
  const incomingById = new Map(incoming.map((place) => [place.id, place]));
  const merged = [];
  for (const place of stored) {
    const theirs = incomingById.get(place.id);
    // A place the caller added and dropped is gone; anyone else's stays.
    if (!theirs && place.addedBy === callerId) continue;
    const others = place.voters.filter((voter) => voter !== callerId);
    const mine = theirs ? theirs.voters?.includes(callerId) : place.voters.includes(callerId);
    merged.push({ ...place, voters: mine ? [...others, callerId] : others });
  }
  const storedIds = new Set(stored.map((place) => place.id));
  let added = 0;
  for (const place of incoming) {
    if (storedIds.has(place.id) || added >= PLACE_LIMITS.perPersonPerSave || merged.length >= PLACE_LIMITS.perPlan) continue;
    merged.push({ ...place, addedBy: callerId, voters: place.voters?.includes(callerId) ? [callerId] : [] });
    added += 1;
  }
  return merged;
}
