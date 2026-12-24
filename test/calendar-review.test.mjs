import { test } from "node:test";
import assert from "node:assert/strict";
import { calendarCheckFor, normalizeCalendarCheck } from "../lib/calendar-health.js";
import { mergeMemberRsvp } from "../lib/hangout-history.js";

const GOOD = "2026-12-20T10:00:00.000Z";
const BAD = "2026-12-21T10:00:00.000Z";

test("a check remembers which device wrote it, and only then", () => {
  const sources = [{ type: "ics", failedAt: BAD, syncedAt: GOOD, problem: "nope" }];
  assert.equal(calendarCheckFor(sources, "laptop-1").deviceId, "laptop-1");
  assert.equal("deviceId" in calendarCheckFor(sources), false);
  assert.equal(normalizeCalendarCheck({ state: "not-connected", deviceId: "laptop-1" }).deviceId, "laptop-1");
});

test("a moved time does not carry the mover's answer for the old time", () => {
  const previous = { id: "p", chosen: "2026-12-26T18:00:00.000Z", rsvp: { at: "2026-12-26T18:00:00.000Z", answers: { me: "yes", other: "yes" } } };
  const next = { id: "p", chosen: "2026-12-27T18:00:00.000Z", rsvp: { at: "2026-12-26T18:00:00.000Z", answers: { me: "yes" } } };
  const merged = mergeMemberRsvp(previous, next, "me");
  assert.equal(merged.answers.me, undefined);
  assert.equal(merged.at, "2026-12-27T18:00:00.000Z");
  assert.equal(merged.stale.yes, 2);
});
