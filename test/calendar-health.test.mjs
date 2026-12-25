import { test } from "node:test";
import assert from "node:assert/strict";
import { calendarCheckFor, calendarCheckLabel, calendarCheckDetail, normalizeCalendarCheck, isNotConnected } from "../lib/calendar-health.js";
import { busyBlocksFor, normalizeWorkspaceState, whoIsFree } from "../lib/planner.js";
import { guestView } from "../lib/guests.js";

const GOOD = "2026-12-20T09:00:00.000Z";
const BAD = "2026-12-21T09:14:00.000Z";
const DAY = new Date("2026-12-22T12:00:00.000Z");

test("a calendar that keeps syncing has no check", () => {
  assert.equal(calendarCheckFor([]), null);
  assert.equal(calendarCheckFor([{ type: "ics", syncedAt: GOOD }]), null);
  // A failure that was followed by a good sync is over.
  assert.equal(calendarCheckFor([{ type: "ics", syncedAt: GOOD, failedAt: "2026-12-19T09:00:00.000Z", problem: "x" }]), null);
});

test("a calendar that failed after its last good sync says so, with that last check", () => {
  const check = calendarCheckFor([
    { type: "ics", syncedAt: GOOD },
    { type: "google", syncedAt: "2026-12-19T08:00:00.000Z", failedAt: BAD, problem: "Could not reach Google Calendar." },
  ]);
  assert.equal(check.state, "not-connected");
  assert.equal(check.checkedAt, new Date(GOOD).toISOString());
  assert.equal(check.problem, "Could not reach Google Calendar.");
});

test("a calendar that never synced has no last check, and the label says so", () => {
  const check = calendarCheckFor([{ type: "ics", failedAt: BAD, problem: "nope" }]);
  assert.equal(check.checkedAt, undefined);
  assert.equal(calendarCheckLabel(check), "Not connected");
  assert.equal(calendarCheckDetail(check), "Calendar not connected, never checked");
});

test("the tooltip carries the last check time; the grid label stays short", () => {
  assert.equal(calendarCheckLabel({ state: "not-connected", checkedAt: GOOD }), "Not connected");
  const detail = calendarCheckDetail({ state: "not-connected", checkedAt: GOOD });
  assert.match(detail, /^Calendar not connected, last checked /);
});

test("stored checks are cleaned: only the not-connected state survives", () => {
  assert.equal(normalizeCalendarCheck({ state: "other", checkedAt: GOOD }), null);
  assert.equal(normalizeCalendarCheck({ state: "not-connected", checkedAt: "junk" }).checkedAt, undefined);
  assert.equal(normalizeCalendarCheck({ state: "not-connected", checkedAt: GOOD, problem: "x".repeat(300) }).problem.length, 120);
});

const covering = {
  id: "m1", name: "Sam", coverage: { from: "2026-12-01", to: "2027-01-31" }, busy: [],
};

test("a person whose calendar is not connected is unknown, never free", () => {
  const free = { ...covering };
  const disconnected = { ...covering, calendarCheck: { state: "not-connected", checkedAt: GOOD } };
  assert.notEqual(busyBlocksFor(free, DAY), null, "shared and covered, so known");
  assert.equal(busyBlocksFor(disconnected, DAY), null);
  const start = new Date("2026-12-23T10:00:00.000Z");
  const end = new Date("2026-12-23T11:00:00.000Z");
  assert.deepEqual(whoIsFree([free], start, end).free.map((m) => m.id), ["m1"]);
  const result = whoIsFree([disconnected], start, end);
  assert.deepEqual(result.free, []);
  assert.deepEqual(result.unknown.map((m) => m.id), ["m1"]);
});

test("the check survives a save and is kept on the member row", () => {
  const state = normalizeWorkspaceState({
    members: [{ id: "m1", name: "Sam", calendarCheck: { state: "not-connected", checkedAt: GOOD, problem: "x" } }],
  });
  assert.equal(isNotConnected(state.members[0]), true);
  assert.equal(state.members[0].calendarCheck.checkedAt, new Date(GOOD).toISOString());
  const cleared = normalizeWorkspaceState({ members: [{ id: "m1", name: "Sam" }] });
  assert.equal(cleared.members[0].calendarCheck, undefined);
});

test("guests see only that the calendar is not connected, with its last check", () => {
  const state = normalizeWorkspaceState({
    name: "Crew",
    members: [{ id: "m1", name: "Sam", calendarCheck: { state: "not-connected", checkedAt: GOOD, problem: "secret text" } }],
  });
  const view = guestView(state);
  const sam = view.members.find((member) => member.id === "m1");
  assert.deepEqual(sam.calendarCheck, { state: "not-connected", checkedAt: new Date(GOOD).toISOString() });
  assert.equal(JSON.stringify(view).includes("secret text"), false);
});
