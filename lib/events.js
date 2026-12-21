// Local events to suggest as group ideas ("Happening near you").
//
// The source is Ticketmaster's Discovery API (free key, 5,000 calls a day).
// The server calls it (api/calendar.js, GET /api/events) so the key stays
// secret; this file builds the request and turns the answer into the small
// shape the app shows. Only the city and the dates leave Waddle: never names,
// schedules or anything about the group.

export const EVENTS_MAX = 12;
export const EVENTS_MAX_DAYS = 31;
const CITY_PATTERN = /^[\p{L}\p{M}][\p{L}\p{M} .'’-]{0,59}$/u;

/** A city name as typed ("Toronto", "St. John's"), or "" if it isn't one. */
export function cleanCity(value) {
  const city = String(value ?? "").trim().replace(/\s+/g, " ");
  return CITY_PATTERN.test(city) ? city : "";
}

/** Only https links leave the server, so a bad record can't become a javascript: link. */
export function httpsUrl(value) {
  try {
    const url = new URL(String(value));
    return url.protocol === "https:" && !url.username && !url.password ? url.href : "";
  } catch {
    return "";
  }
}

function isoSeconds(date) {
  return date.toISOString().replace(/\.\d{3}Z$/, "Z");
}

/**
 * The Discovery API search for a city between two dates (at most a month).
 * Returns null when the input can't make a sensible search.
 */
export function eventsSearchUrl({ apiKey, city, from, to, size = EVENTS_MAX }) {
  const name = cleanCity(city);
  const start = new Date(from);
  const end = new Date(to);
  if (!apiKey || !name || Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) return null;
  const capped = new Date(Math.min(end.getTime(), start.getTime() + EVENTS_MAX_DAYS * 86400000));
  const url = new URL("https://app.ticketmaster.com/discovery/v2/events.json");
  url.searchParams.set("apikey", apiKey);
  url.searchParams.set("city", name);
  url.searchParams.set("startDateTime", isoSeconds(start));
  url.searchParams.set("endDateTime", isoSeconds(capped));
  url.searchParams.set("sort", "date,asc");
  url.searchParams.set("size", String(Math.min(Math.max(1, size), 50)));
  return url.href;
}

function shortText(value, max) {
  return String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
}

/** The widest 16:9 picture under ~1000px, for the idea card. */
function pickImage(images) {
  const usable = (Array.isArray(images) ? images : [])
    .map((image) => ({ url: httpsUrl(image?.url), width: Number(image?.width) || 0, ratio: image?.ratio }))
    .filter((image) => image.url);
  const wide = usable.filter((image) => image.ratio === "16_9" && image.width <= 1100).sort((a, b) => b.width - a.width);
  return (wide[0] || usable[0])?.url || "";
}

/** Turns a Discovery API answer into [{ id, title, start, allDay, venue, city, category, url, image }]. */
export function normalizeEvents(payload, { max = EVENTS_MAX } = {}) {
  const raw = payload?._embedded?.events;
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  const events = [];
  for (const event of raw) {
    const title = shortText(event?.name, 80);
    const id = shortText(event?.id, 40);
    const dates = event?.dates?.start || {};
    const allDay = !dates.dateTime;
    const start = dates.dateTime ? new Date(dates.dateTime) : dates.localDate ? new Date(`${dates.localDate}T00:00:00Z`) : null;
    if (!title || !id || !start || Number.isNaN(start.getTime())) continue;
    // The same show on several nights reads as one idea.
    const key = title.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const venue = event?._embedded?.venues?.[0] || {};
    const classification = event?.classifications?.[0] || {};
    const category = [classification.genre?.name, classification.segment?.name].find((name) => name && name !== "Undefined") || "";
    events.push({
      id,
      title,
      start: allDay ? dates.localDate : start.toISOString(),
      allDay,
      venue: shortText(venue.name, 80),
      city: shortText(venue.city?.name, 60),
      category: shortText(category, 24),
      url: httpsUrl(event?.url),
      image: pickImage(event?.images),
    });
    if (events.length >= max) break;
  }
  return events;
}
