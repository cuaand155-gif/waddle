// "Need ideas?" (lib/activities.js) and "Happening near you" (lib/events.js,
// GET /api/calendar?kind=events). No real event service is called: fetch is faked.
import test from "node:test";
import assert from "node:assert/strict";
import { seasonOf, suggestActivities } from "../lib/activities.js";
import { cleanCity, eventsSearchUrl, httpsUrl, normalizeEvents } from "../lib/events.js";
import { normalizeWorkspaceState } from "../lib/planner.js";
import calendarHandler, { clearEventsCache } from "../api/calendar.js";

function mockResponse() {
  const captured = { headers: {}, status: null, body: null };
  return {
    captured,
    setHeader(name, value) {
      captured.headers[name] = value;
    },
    status(code) {
      captured.status = code;
      return this;
    },
    json(body) {
      captured.body = body;
      return this;
    },
  };
}

test("seasons follow the northern hemisphere", () => {
  assert.equal(seasonOf(new Date(2026, 0, 10)), "winter");
  assert.equal(seasonOf(new Date(2026, 3, 10)), "spring");
  assert.equal(seasonOf(new Date(2026, 6, 10)), "summer");
  assert.equal(seasonOf(new Date(2026, 9, 10)), "fall");
  assert.equal(seasonOf(new Date(2026, 11, 21)), "winter");
});

test("activity ideas fit the season and the group, skip ones the group has, and turn over weekly", () => {
  const winter = suggestActivities({ now: new Date(2026, 11, 21), groupSize: 5 });
  assert.equal(winter.length, 6);
  assert.ok(!winter.some((idea) => /Beach|Picnic/.test(idea.title)), "no summer ideas in December");
  assert.ok(winter.slice(0, 2).every((idea) => idea.season === "winter"));

  const pair = suggestActivities({ now: new Date(2026, 11, 21), groupSize: 2, count: 30 });
  assert.ok(!pair.some((idea) => idea.title === "Karaoke" || idea.title === "Escape room"), "group-sized ideas need enough people");

  const skipping = suggestActivities({ now: new Date(2026, 11, 21), groupSize: 5, existingTitles: ["board game night"], count: 30 });
  assert.ok(!skipping.some((idea) => idea.title === "Board game night"));

  const nextWeek = suggestActivities({ now: new Date(2026, 11, 28), groupSize: 5 });
  assert.notDeepEqual(winter.map((idea) => idea.title), nextWeek.map((idea) => idea.title));
});

test("a city is a plain name; links are https only", () => {
  assert.equal(cleanCity("  St. John's "), "St. John's");
  assert.equal(cleanCity("Montréal"), "Montréal");
  assert.equal(cleanCity("<script>"), "");
  assert.equal(cleanCity("a".repeat(80)), "");
  assert.equal(httpsUrl("https://www.ticketmaster.ca/event/1"), "https://www.ticketmaster.ca/event/1");
  assert.equal(httpsUrl("javascript:alert(1)"), "");
  assert.equal(httpsUrl("http://example.com"), "");
  assert.equal(httpsUrl("https://user:pass@example.com"), "");
});

test("the search sends only the city and dates, at most a month", () => {
  const url = new URL(eventsSearchUrl({ apiKey: "k", city: "Toronto", from: "2026-12-21T05:00:00Z", to: "2027-03-01T00:00:00Z" }));
  assert.equal(url.origin, "https://app.ticketmaster.com");
  assert.equal(url.searchParams.get("city"), "Toronto");
  assert.equal(url.searchParams.get("startDateTime"), "2026-12-21T05:00:00Z");
  assert.equal(url.searchParams.get("endDateTime"), "2027-01-21T05:00:00Z");
  assert.deepEqual([...url.searchParams.keys()].sort(), ["apikey", "city", "endDateTime", "size", "sort", "startDateTime"]);
  assert.equal(eventsSearchUrl({ apiKey: "", city: "Toronto", from: 1, to: 2 }), null);
  assert.equal(eventsSearchUrl({ apiKey: "k", city: "Toronto", from: "2026-12-22", to: "2026-12-21" }), null);
});

const SAMPLE = {
  _embedded: {
    events: [
      {
        id: "e1",
        name: "Jazz Night",
        url: "https://www.ticketmaster.ca/jazz/e1",
        dates: { start: { dateTime: "2026-12-23T00:30:00Z", localDate: "2026-12-22" } },
        classifications: [{ segment: { name: "Music" }, genre: { name: "Jazz" } }],
        images: [
          { url: "https://img/tiny.jpg", width: 100, ratio: "3_2" },
          { url: "https://img/wide.jpg", width: 1024, ratio: "16_9" },
          { url: "https://img/huge.jpg", width: 2048, ratio: "16_9" },
        ],
        _embedded: { venues: [{ name: "The Rex", city: { name: "Toronto" } }] },
      },
      { id: "e2", name: "Jazz Night", dates: { start: { dateTime: "2026-12-24T00:30:00Z" } } },
      { id: "e3", name: "Winter Fest", url: "javascript:alert(1)", dates: { start: { localDate: "2026-12-27" } }, classifications: [{ segment: { name: "Undefined" } }] },
      { id: "e4", name: "", dates: { start: { localDate: "2026-12-27" } } },
    ],
  },
};

test("events come back small: one per show, https links, a sensible picture", () => {
  const events = normalizeEvents(SAMPLE);
  assert.deepEqual(events.map((event) => event.title), ["Jazz Night", "Winter Fest"]);
  assert.deepEqual(events[0], {
    id: "e1",
    title: "Jazz Night",
    start: "2026-12-23T00:30:00.000Z",
    allDay: false,
    venue: "The Rex",
    city: "Toronto",
    category: "Jazz",
    url: "https://www.ticketmaster.ca/jazz/e1",
    image: "https://img/wide.jpg",
  });
  assert.equal(events[1].allDay, true);
  assert.equal(events[1].start, "2026-12-27");
  assert.equal(events[1].url, "");
  assert.equal(events[1].category, "");
  assert.deepEqual(normalizeEvents({}), []);
});

test("the group's city is saved as a plain name", () => {
  assert.equal(normalizeWorkspaceState({ settings: { city: "Toronto" } }).settings.city, "Toronto");
  assert.equal(normalizeWorkspaceState({ settings: { city: "<b>x</b>" } }).settings.city, "");
  assert.equal(normalizeWorkspaceState({}).settings.city, "");
});

function eventsRequest(query, headers = {}) {
  return { method: "GET", headers, query: { kind: "events", ...query } };
}

test("events endpoint: off without a key, signed-in only, cached, and never sends anything but city and dates", async (t) => {
  clearEventsCache();
  delete process.env.TICKETMASTER_API_KEY;
  let response = mockResponse();
  await calendarHandler(eventsRequest({ city: "Toronto" }), response);
  assert.deepEqual(response.captured.body, { configured: false, events: [] });

  process.env.TICKETMASTER_API_KEY = "tm-key";
  process.env.SUPABASE_URL = "https://example.supabase.co";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "service-role-key";
  t.after(() => {
    delete process.env.TICKETMASTER_API_KEY;
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  });
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    calls.push(String(url));
    if (String(url).includes("/auth/v1/user")) {
      const ok = init?.headers?.Authorization === "Bearer good";
      return new Response(JSON.stringify(ok ? { id: "user-1" } : {}), { status: ok ? 200 : 401 });
    }
    return new Response(JSON.stringify(SAMPLE), { status: 200 });
  });

  response = mockResponse();
  await calendarHandler(eventsRequest({}), response);
  assert.deepEqual(response.captured.body, { configured: true, events: [] }, "no city: events are on, ask where");

  response = mockResponse();
  await calendarHandler(eventsRequest({ city: "Toronto" }), response);
  assert.equal(response.captured.status, 401);

  const query = { city: "Toronto", from: "2026-12-21T05:00:00Z", to: "2027-01-04T05:00:00Z" };
  response = mockResponse();
  await calendarHandler(eventsRequest(query, { authorization: "Bearer good" }), response);
  assert.equal(response.captured.status, 200);
  assert.equal(response.captured.body.events.length, 2);
  const upstream = calls.filter((url) => url.startsWith("https://app.ticketmaster.com"));
  assert.equal(upstream.length, 1);
  assert.equal(new URL(upstream[0]).searchParams.get("city"), "Toronto");

  response = mockResponse();
  await calendarHandler(eventsRequest(query, { authorization: "Bearer good" }), response);
  assert.equal(calls.filter((url) => url.startsWith("https://app.ticketmaster.com")).length, 1, "the second ask is served from the cache");

  response = mockResponse();
  await calendarHandler(eventsRequest({ city: "<script>" }, { authorization: "Bearer good" }), response);
  assert.equal(response.captured.status, 400);
});
