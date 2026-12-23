// Tied time votes: the best-time suggestion never commits a time by itself.
import { test } from "node:test";
import assert from "node:assert/strict";
import { suggestBestTime } from "../lib/hangout.js";

const NOW = new Date("2027-01-10T12:00:00Z");
const opt = (id, start, voters, free = 2) => ({ id, start, end: start, voters, free });

test("a tie on votes is shown as a tie, and the soonest is only suggested", () => {
  const best = suggestBestTime([
    opt("late", "2027-01-20T18:00:00Z", ["a", "b"]),
    opt("early", "2027-01-15T18:00:00Z", ["c", "d"]),
  ], { memberCount: 4, now: NOW });
  assert.equal(best.id, "early");
  assert.equal(best.tied, 2);
  assert.match(best.reason, /tied 2 ways · soonest shown · an organizer picks/);
});

test("a single leader is not a tie", () => {
  const best = suggestBestTime([
    opt("a", "2027-01-15T18:00:00Z", ["x", "y"]),
    opt("b", "2027-01-16T18:00:00Z", ["x"]),
  ], { memberCount: 2, now: NOW });
  assert.equal(best.id, "a");
  assert.equal(best.tied, 1);
  assert.doesNotMatch(best.reason, /tied/);
});

test("the tie counts every option that shares the top votes and availability", () => {
  const best = suggestBestTime([
    opt("a", "2027-01-15T18:00:00Z", ["x"]),
    opt("b", "2027-01-16T18:00:00Z", ["x"]),
    opt("c", "2027-01-17T18:00:00Z", ["x"]),
    opt("d", "2027-01-18T18:00:00Z", ["x", "y"]),
  ], { memberCount: 2, now: NOW });
  assert.equal(best.id, "d");
  assert.equal(best.tied, 1);
});

test("nothing is returned when no time is still in the future", () => {
  assert.equal(suggestBestTime([opt("old", "2026-01-01T18:00:00Z", ["x"])], { now: NOW }), null);
});
