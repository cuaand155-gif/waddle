import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanHoursLimit, cutWindows, hoursLimitBusy, hoursLimitRules } from "../lib/hours-limit.js";
import { freeTogether } from "../lib/planner.js";

const MONDAY = new Date(2027, 0, 11);
const at = (hour) => new Date(2027, 0, 11, hour, 0, 0, 0);
const hm = (date) => `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;

test("only whole valid hours are kept, and an 'after' that isn't later than 'before' is dropped", () => {
  assert.equal(cleanHoursLimit({}), null);
  assert.equal(cleanHoursLimit(null), null);
  assert.deepEqual(cleanHoursLimit({ before: "12:00" }), { before: "12:00", after: null });
  assert.deepEqual(cleanHoursLimit({ after: "19:00" }), { before: null, after: "19:00" });
  assert.deepEqual(cleanHoursLimit({ before: "12:00", after: "19:00" }), { before: "12:00", after: "19:00" });
  assert.equal(cleanHoursLimit({ before: "12:30" }), null, "half hours are not allowed");
  assert.equal(cleanHoursLimit({ before: "00:00" }), null, "midnight is not a useful limit");
  assert.deepEqual(cleanHoursLimit({ before: "19:00", after: "07:00" }), { before: "19:00", after: null });
  assert.deepEqual(cleanHoursLimit({ before: "12:00", after: "12:00" }), { before: "12:00", after: null });
});

test("'not before 12pm' and 'not after 7pm' become busy blocks on every day", () => {
  const rules = hoursLimitRules({ before: "12:00", after: "19:00" });
  assert.equal(rules.length, 2);
  const busy = hoursLimitBusy({ before: "12:00", after: "19:00" }, MONDAY, new Date(2027, 0, 12));
  assert.equal(busy.length, 2);
  assert.equal(hm(busy[0].start), "00:00");
  assert.equal(hm(busy[0].end), "12:00");
  assert.equal(hm(busy[1].start), "19:00");
  assert.equal(busy[1].end.getTime(), new Date(2027, 0, 12, 0, 0).getTime(), "after 7pm runs to midnight");
});

test("a week with no limit adds no busy time", () => {
  assert.deepEqual(hoursLimitBusy(null, MONDAY, new Date(2027, 0, 18)), []);
});

test("cutWindows removes limited hours and keeps what is left", () => {
  const windows = [{ day: { date: MONDAY }, start: at(9), end: at(17), hours: 8, memberIds: ["a"] }];
  const busy = hoursLimitBusy({ before: "12:00" }, MONDAY, new Date(2027, 0, 12));
  const cut = cutWindows(windows, busy, { minHours: 1 });
  assert.equal(cut.length, 1);
  assert.equal(hm(cut[0].start), "12:00");
  assert.equal(hm(cut[0].end), "17:00");
  assert.equal(cut[0].hours, 5);
  assert.deepEqual(cut[0].memberIds, ["a"], "other window fields are kept");
});

test("a cut piece shorter than the minimum is dropped", () => {
  const windows = [{ day: { date: MONDAY }, start: at(10), end: at(14), hours: 4, memberIds: [] }];
  const busy = hoursLimitBusy({ before: "12:00" }, MONDAY, new Date(2027, 0, 12));
  assert.equal(cutWindows(windows, busy, { minHours: 3 }).length, 0);
  assert.equal(cutWindows(windows, busy, { minHours: 2 }).length, 1);
});

test("the friend 'You're both free' list skips hours before the limit", () => {
  const week = [{ date: MONDAY }];
  const limitBusy = hoursLimitBusy({ before: "12:00" }, MONDAY, new Date(2027, 0, 12));
  const free = freeTogether(week, limitBusy, { dayStart: 8, dayEnd: 18, minHours: 1, now: new Date(2027, 0, 1) });
  assert.equal(hm(free[0].start), "12:00");
  assert.equal(hm(free[0].end), "18:00");
});
