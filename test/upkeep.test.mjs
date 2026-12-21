// Friendship upkeep (from the Constellations plan): private notes, birthdays,
// catch-up reminders and follow-ups. Nothing is scored and nothing contacts anyone.
import test from "node:test";
import assert from "node:assert/strict";
import {
  addFollowUp, forgetPerson, lastTogetherByFriend, mergeUpkeep, nextBirthday, normalizeBirthday, normalizeUpkeep, removeFollowUp, setFollowUpDone, updatePerson, upkeepSuggestions,
} from "../lib/upkeep.js";

const friends = [{ id: "u_sam", name: "Sam" }, { id: "u_jo", name: "Jo" }];
const at = (iso) => new Date(iso);

test("birthdays: unknown year, leap day either way, real dates only", () => {
  assert.deepEqual(normalizeBirthday({ month: 2, day: 29 }), { month: 2, day: 29 });
  assert.equal(normalizeBirthday({ month: 2, day: 29, year: 2001 }), null, "2001 had no Feb 29");
  assert.equal(normalizeBirthday({ month: 4, day: 31 }), null);
  assert.deepEqual(nextBirthday({ month: 2, day: 29 }, "2027-02-01"), { day: "2027-02-28", inDays: 27 });
  assert.equal(nextBirthday({ month: 2, day: 29 }, "2027-02-01", "mar1").day, "2027-03-01");
  assert.equal(nextBirthday({ month: 2, day: 29 }, "2028-02-01").day, "2028-02-29");
  assert.deepEqual(nextBirthday({ month: 1, day: 5, year: 2000 }, "2026-12-30"), { day: "2027-01-05", inDays: 6, turning: 27 });
  assert.equal(nextBirthday({ month: 12, day: 30 }, "2026-12-30").inDays, 0);
});

test("suggestions explain themselves; no history is unknown, never 'neglected'", () => {
  let upkeep = normalizeUpkeep({});
  upkeep = updatePerson(upkeep, "u_sam", { cadence: "monthly", birthday: { month: 1, day: 3 } });
  upkeep = updatePerson(upkeep, "u_jo", { cadence: "2w" }); // never been together in Waddle
  upkeep = addFollowUp(upkeep, { id: "f1", friendId: "u_sam", text: "Ask about the interview", due: "2026-12-20" });
  upkeep = addFollowUp(upkeep, { id: "f2", friendId: "u_sam", text: "Later thing", due: "2027-02-01" });
  const now = at("2026-12-28T12:00:00");
  const items = upkeepSuggestions(upkeep, friends, { u_sam: "2026-11-01T18:00:00.000Z" }, { now });
  assert.deepEqual(items.map((item) => item.kind), ["follow-up", "birthday", "reconnect"], "an overdue follow-up first");
  assert.match(items[0].why, /8 days ago/);
  assert.match(items[1].title, /Sam's birthday in 6 days/);
  assert.match(items[2].why, /every month.*5\d days ago/i);
  assert.ok(!items.some((item) => item.friendId === "u_jo"), "Jo has no history yet: no nudge");
  for (const item of items) assert.ok(item.why, "every item says why");
  assert.ok(!JSON.stringify(items).match(/score|health|rank/i));
});

test("snooze and pause silence a catch-up reminder; done follow-ups and ex-friends drop out", () => {
  let upkeep = updatePerson(normalizeUpkeep({}), "u_sam", { cadence: "2w", snoozedUntil: "2027-01-05" });
  upkeep = addFollowUp(upkeep, { id: "f1", friendId: "u_sam", text: "Return the book" });
  upkeep = addFollowUp(upkeep, { id: "f2", friendId: "u_gone", text: "Not a friend any more" });
  const now = at("2026-12-28T12:00:00");
  const seen = { u_sam: "2026-10-01T00:00:00.000Z" };
  assert.deepEqual(upkeepSuggestions(upkeep, friends, seen, { now }).map((item) => item.kind), ["follow-up"]);
  upkeep = setFollowUpDone(upkeep, "f1");
  assert.equal(upkeepSuggestions(upkeep, friends, seen, { now }).length, 0);
  upkeep = updatePerson(upkeep, "u_sam", { snoozedUntil: "", pausedUntil: "2027-06-01" });
  assert.equal(upkeepSuggestions(upkeep, friends, seen, { now }).length, 0, "paused");
  upkeep = updatePerson(upkeep, "u_sam", { pausedUntil: "" });
  assert.equal(upkeepSuggestions(upkeep, friends, seen, { now }).length, 1);
});

test("two devices merge: newer edit wins, deletions stay deleted", () => {
  const t1 = at("2026-12-01T00:00:00Z");
  const t2 = at("2026-12-02T00:00:00Z");
  const t3 = at("2026-12-03T00:00:00Z");
  let phone = updatePerson(normalizeUpkeep({}), "u_sam", { note: "old" }, t1);
  phone = addFollowUp(phone, { id: "f1", friendId: "u_sam", text: "Call" }, t1);
  let laptop = updatePerson(phone, "u_sam", { note: "new" }, t2);
  laptop = removeFollowUp(laptop, "f1", t2);
  const merged = mergeUpkeep(phone, laptop);
  assert.equal(merged.people.u_sam.note, "new");
  assert.equal(merged.followUps.length, 0, "the deletion is not undone by the older copy");
  const forgotten = forgetPerson(merged, "u_sam", t3);
  assert.equal(mergeUpkeep(phone, forgotten).people.u_sam, undefined);
  assert.equal(mergeUpkeep(forgotten, phone).people.u_sam, undefined);
});

test("limits and cleaning: note length, interests, unknown fields dropped", () => {
  const upkeep = normalizeUpkeep({
    people: { u_sam: { note: "x".repeat(2000), interests: ["a", "a", " b ", "", ...Array(20).fill("c").map((c, i) => c + i)], cadence: "daily", secret: "nope" } },
    followUps: [{ id: "f", friendId: "u_sam", text: "<b>hi</b>", due: "2026-02-30" }],
  });
  assert.equal(upkeep.people.u_sam.note.length, 1000);
  assert.equal(upkeep.people.u_sam.interests.length, 10);
  assert.equal(upkeep.people.u_sam.cadence, "none");
  assert.equal(upkeep.people.u_sam.secret, undefined);
  assert.equal(upkeep.followUps[0].due, undefined, "not a real day");
});

test("last time together comes from finished hangouts only", () => {
  const now = at("2026-12-28T12:00:00Z");
  const last = lastTogetherByFriend([
    { at: "2026-11-01T18:00:00Z", end: "2026-11-01T20:00:00Z", with: ["u_sam", "u_jo"] },
    { at: "2026-12-10T18:00:00Z", end: "2026-12-10T20:00:00Z", with: ["u_sam"] },
    { at: "2027-01-10T18:00:00Z", end: "2027-01-10T20:00:00Z", with: ["u_jo"] },
  ], now);
  assert.deepEqual(last, { u_sam: "2026-12-10T18:00:00.000Z", u_jo: "2026-11-01T18:00:00.000Z" });
});
