// Taste matching for Waddle Eats: solo restaurant picks and the group blend.
// Shared by the browser (eats.js) and tests, so it stays dependency-free and
// never touches `window` or `process`.
//
// Rules (see the concept doc and CLAUDE.md):
// - Hard rules (diet, budget, travel distance) filter places out. They are
//   never just a penalty.
// - The group score mixes the average and the lowest member score, so one
//   unhappy person pulls a place down sharply ("least misery").
// - Nobody's rules or scores are shown to others: a filtered place never says
//   whose rule removed it, and a member's match is a coarse label.

export const DIETS = ["vegetarian", "vegan", "halal", "gluten-free"];
export const PRICE_LEVELS = [1, 2, 3, 4];
export const LIKE = { dislike: -1, neutral: 0, like: 1, love: 2 };
export const VIBES = ["cozy", "lively", "patio", "date night", "good for groups", "quick bite", "late night"];

export const TASTE_LIMITS = { name: 40, members: 12, cuisines: 40, vibes: 12 };

const NEUTRAL_SCORE = 55;

function clampText(value, max) {
  return String(value ?? "").trim().slice(0, max);
}

/** Cleans a taste profile from storage or a form. Unknown fields are dropped. */
export function normalizeProfile(input = {}) {
  const raw = input && typeof input === "object" ? input : {};
  const diet = Array.isArray(raw.diet) ? DIETS.filter((d) => raw.diet.includes(d)) : [];
  const budget = PRICE_LEVELS.includes(Number(raw.budget)) ? Number(raw.budget) : 4;
  const km = Number(raw.maxKm);
  const maxKm = Number.isFinite(km) && km > 0 ? Math.min(km, 100) : null;
  const cuisines = {};
  if (raw.cuisines && typeof raw.cuisines === "object") {
    for (const [key, value] of Object.entries(raw.cuisines).slice(0, TASTE_LIMITS.cuisines)) {
      const level = Number(value);
      const name = clampText(key, 30).toLowerCase();
      if (name && level >= -1 && level <= 2 && level !== 0) cuisines[name] = Math.round(level);
    }
  }
  const vibes = Array.isArray(raw.vibes) ? VIBES.filter((v) => raw.vibes.includes(v)).slice(0, TASTE_LIMITS.vibes) : [];
  return {
    id: clampText(raw.id, 40) || null,
    name: clampText(raw.name, TASTE_LIMITS.name) || "Someone",
    diet,
    budget,
    maxKm,
    area: clampText(raw.area, 40) || null,
    cuisines,
    vibes,
    known: raw.known === false ? false : Object.keys(cuisines).length > 0 || vibes.length > 0,
  };
}

/** Great-circle distance in km between two {lat, lng} points. */
export function distanceKm(a, b) {
  if (!a || !b) return null;
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

/**
 * Returns why a place breaks this person's hard rules, or null if it passes.
 * `areas` maps an area key to {lat, lng}.
 */
export function hardRuleFailure(profile, place, areas = {}) {
  for (const diet of profile.diet) {
    if (!place.diet?.includes(diet)) return "diet";
  }
  if (place.price > profile.budget) return "budget";
  if (profile.maxKm && profile.area && areas[profile.area]) {
    const km = distanceKm(areas[profile.area], place);
    if (km !== null && km > profile.maxKm) return "distance";
  }
  return null;
}

/** Scores one place for one person, 0 to 100, with short reasons. */
export function scorePlace(profile, place, areas = {}) {
  if (!profile.known) return { score: NEUTRAL_SCORE, reasons: [], known: false };
  let score = 50;
  const reasons = [];
  const cuisines = place.cuisines?.length ? place.cuisines : [place.cuisine].filter(Boolean);
  let best = 0;
  let worst = 0;
  for (const cuisine of cuisines) {
    const level = profile.cuisines[cuisine] ?? 0;
    best = Math.max(best, level);
    worst = Math.min(worst, level);
  }
  if (best === 2) {
    score += 30;
    reasons.push(`you love ${cuisines.find((c) => profile.cuisines[c] === 2)}`);
  } else if (best === 1) {
    score += 15;
    reasons.push(`you like ${cuisines.find((c) => profile.cuisines[c] === 1)}`);
  }
  if (worst === -1 && best <= 0) score -= 35;

  const sharedVibes = profile.vibes.filter((v) => place.vibes?.includes(v));
  if (sharedVibes.length) {
    score += Math.min(sharedVibes.length, 2) * 8;
    reasons.push(sharedVibes.slice(0, 2).join(" and "));
  }

  // Cheaper than your limit is a small plus; right at it is neutral.
  if (place.price < profile.budget) score += 3;

  if (profile.area && areas[profile.area]) {
    const km = distanceKm(areas[profile.area], place);
    if (km !== null) {
      if (km <= 2) {
        score += 6;
        reasons.push("close by");
      } else if (km > 8) {
        score -= Math.min(10, Math.round(km - 8));
      }
    }
  }
  return { score: Math.max(0, Math.min(100, Math.round(score))), reasons, known: true };
}

/** A coarse label others may see instead of a number. */
export function matchLabel(score) {
  if (score >= 80) return "loves it";
  if (score >= 62) return "good";
  if (score >= 45) return "fine";
  return "so-so";
}

/** Solo "for you" list: places passing your rules, best match first. */
export function recommend(profile, places, { areas = {}, limit = 10 } = {}) {
  const person = normalizeProfile(profile);
  return places
    .filter((place) => !hardRuleFailure(person, place, areas))
    .map((place) => ({ place, ...scorePlace(person, place, areas) }))
    .sort((a, b) => b.score - a.score || a.place.name.localeCompare(b.place.name))
    .slice(0, limit);
}

/** Mixes the average and the lowest score. alpha = weight on the average. */
export function groupScore(scores, alpha = 0.5) {
  if (!scores.length) return 0;
  const average = scores.reduce((sum, s) => sum + s, 0) / scores.length;
  const lowest = Math.min(...scores);
  return Math.round(alpha * average + (1 - alpha) * lowest);
}

/**
 * The group blend. Returns a diverse shortlist everyone can eat at.
 *
 * - members: taste profiles (normalized here).
 * - fairness: optional {memberId: boost} (0 to 10) for people whose picks
 *   lost recently; it lifts their scores for places they like before blending.
 * - maxPerCuisine keeps the shortlist a real choice.
 *
 * Each result lists every member's coarse label, never their number or rules.
 * `filtered` counts places removed by someone's hard rule, without saying whose.
 */
export function blend(members, places, { areas = {}, alpha = 0.5, limit = 6, maxPerCuisine = 2, fairness = {} } = {}) {
  const people = members.slice(0, TASTE_LIMITS.members).map(normalizeProfile);
  if (!people.length) return { shortlist: [], filtered: 0, unknown: [] };
  let filtered = 0;
  const scored = [];
  for (const place of places) {
    if (people.some((person) => hardRuleFailure(person, place, areas))) {
      filtered += 1;
      continue;
    }
    const perMember = people.map((person) => {
      const { score, reasons, known } = scorePlace(person, place, areas);
      // The boost lifts only places this person actually likes, so it favours
      // their picks instead of raising everything equally.
      const boost = Math.max(0, Math.min(10, Number(fairness[person.id]) || 0));
      const lift = Math.round((boost * Math.max(0, score - 50)) / 25);
      return { id: person.id, name: person.name, score: Math.min(100, score + lift), reasons, known };
    });
    scored.push({
      place,
      groupScore: groupScore(perMember.map((m) => m.score), alpha),
      perMember,
    });
  }
  scored.sort((a, b) => b.groupScore - a.groupScore || a.place.name.localeCompare(b.place.name));

  const shortlist = [];
  const perCuisine = {};
  for (const entry of scored) {
    const cuisine = entry.place.cuisine;
    if ((perCuisine[cuisine] ?? 0) >= maxPerCuisine) continue;
    perCuisine[cuisine] = (perCuisine[cuisine] ?? 0) + 1;
    shortlist.push({
      place: entry.place,
      groupScore: entry.groupScore,
      members: entry.perMember.map((m) => ({ id: m.id, name: m.name, label: m.known ? matchLabel(m.score) : "unknown" })),
      why: whyForGroup(entry.perMember),
    });
    if (shortlist.length >= limit) break;
  }
  return { shortlist, filtered, unknown: people.filter((p) => !p.known).map((p) => p.name) };
}

/** One line on why a place suits the group, without exposing anyone's rules. */
function whyForGroup(perMember) {
  const known = perMember.filter((m) => m.known);
  if (!known.length) return "Fits everyone's basics";
  const fans = known.filter((m) => m.score >= 80).map((m) => m.name);
  const lowest = Math.min(...known.map((m) => m.score));
  if (fans.length && lowest >= 62) return `${listNames(fans)} will love it, and it's good for everyone`;
  if (lowest >= 62) return "Good for everyone";
  if (fans.length) return `${listNames(fans)} will love it`;
  return "Fits everyone's basics";
}

function listNames(names) {
  if (names.length <= 2) return names.join(" and ");
  return `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

/**
 * After a group picks, people whose favourite lost get a small boost next time.
 * Returns a new fairness map; boosts decay so nobody keeps one forever.
 */
export function updateFairness(fairness = {}, members, shortlist, pickedId) {
  const next = {};
  for (const [id, value] of Object.entries(fairness)) {
    const decayed = Math.floor(Number(value) / 2);
    if (decayed > 0) next[id] = decayed;
  }
  const picked = shortlist.find((s) => s.place.id === pickedId);
  if (!picked) return next;
  for (const member of picked.members) {
    if (!member.id) continue;
    const happy = member.label === "loves it" || member.label === "good";
    if (!happy) next[member.id] = Math.min(10, (next[member.id] ?? 0) + 4);
  }
  return next;
}
