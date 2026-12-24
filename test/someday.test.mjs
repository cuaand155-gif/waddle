import { test } from "node:test";
import assert from "node:assert/strict";
import { BUCKET_KINDS, COST_BANDS, addSomeday, addSomedayEvidence, archiveSomeday, guestSomedayView, markSomedayDone, normalizeSomeday, rankSomeday, reopenSomeday, toggleSomedayVote, SOMEDAY_LIMIT, TITLE_MAX } from "../lib/someday.js";
import { flagOn, FLAGS } from "../lib/flags.js";

const now = "2026-12-23T12:00:00.000Z";

test("the someday flag is on; an override can turn it off, and only a real true or false counts", () => {
  assert.equal(FLAGS.someday, true);
  assert.equal(flagOn("someday"), true);
  assert.equal(flagOn("someday", { someday: false }), false);
  assert.equal(flagOn("someday", { someday: "yes" }), false, "only a real true turns a flag on");
});

test("adding trims, caps the title and records who added it", () => {
  const { list, item } = addSomeday([], { id: "s1", title: "  Go   to   Iceland  ", note: "in winter", memberId: "m1", now });
  assert.equal(item.title, "Go to Iceland");
  assert.equal(item.addedBy, "m1");
  assert.equal(list.length, 1);
  const long = addSomeday([], { id: "s2", title: "x".repeat(200), memberId: "m1", now });
  assert.equal(long.item.title.length, TITLE_MAX);
});

test("adding refuses an empty title, an empty member id, a missing time and duplicates", () => {
  assert.match(addSomeday([], { id: "s1", title: "   ", memberId: "m1", now }).error, /name/);
  assert.match(addSomeday([], { id: "s1", title: "Ok", memberId: "", now }).error, /members/);
  assert.ok(addSomeday([], { id: "s1", title: "Ok", memberId: "m1", now: "nope" }).error);
  const first = addSomeday([], { id: "s1", title: "Sky diving", memberId: "m1", now });
  assert.match(addSomeday(first.list, { id: "s2", title: "sky  DIVING", memberId: "m2", now }).error, /already/);
});

test("a list is capped, and a full list refuses new items", () => {
  const raw = Array.from({ length: SOMEDAY_LIMIT + 5 }, (_, i) => ({ id: `s${i}`, title: `Idea ${i}`, addedBy: "m1", votes: [] }));
  assert.equal(normalizeSomeday(raw).length, SOMEDAY_LIMIT);
  assert.match(addSomeday(normalizeSomeday(raw), { id: "late", title: "Late", memberId: "m1", now }).error, /full/);
});

test("bad stored entries are dropped, not crashed on", () => {
  const list = normalizeSomeday([null, 5, { id: "../x", title: "bad id" }, { id: "ok", title: "" }, { id: "good", title: "Kayak", votes: ["m1", "m1", 3, "../evil"] }]);
  assert.deepEqual(list.map((item) => item.id), ["good"]);
  assert.deepEqual(list[0].votes, ["m1"], "votes are unique and must be valid ids");
  assert.deepEqual(normalizeSomeday("not a list"), []);
});

test("a vote toggles for one member, and members don't share votes", () => {
  let list = addSomeday([], { id: "s1", title: "Pottery", memberId: "m1", now }).list;
  list = toggleSomedayVote(list, "s1", "m2");
  list = toggleSomedayVote(list, "s1", "m3");
  assert.deepEqual(list[0].votes, ["m2", "m3"]);
  list = toggleSomedayVote(list, "s1", "m2");
  assert.deepEqual(list[0].votes, ["m3"]);
});

test("only who added an item, or the owner, can archive it; archived items leave the guest view", () => {
  const list = addSomeday([], { id: "s1", title: "Ferris wheel", memberId: "m1", now }).list;
  assert.match(archiveSomeday(list, "s1", { memberId: "m2", ownerId: "m9" }).error, /Only/);
  const byAdder = archiveSomeday(list, "s1", { memberId: "m1", ownerId: "m9" });
  assert.equal(byAdder.list[0].archived, true);
  const byOwner = archiveSomeday(list, "s1", { memberId: "m9", ownerId: "m9" });
  assert.equal(byOwner.list[0].archived, true);
  assert.equal(guestSomedayView(byAdder.list).length, 0);
  assert.match(archiveSomeday(list, "nope", { memberId: "m1", ownerId: "m9" }).error, /gone/);
});

test("marking done keeps the item with a date, once", () => {
  const list = addSomeday([], { id: "s1", title: "Ski trip", memberId: "m1", now }).list;
  const done = markSomedayDone(list, "s1", "2027-02-01T00:00:00.000Z");
  assert.equal(done[0].doneAt, "2027-02-01T00:00:00.000Z");
  const again = markSomedayDone(done, "s1", "2028-01-01T00:00:00.000Z");
  assert.equal(again[0].doneAt, "2027-02-01T00:00:00.000Z", "the first done date stays");
});

test("guests see titles, notes and counts, never voter or adder ids", () => {
  let list = addSomeday([], { id: "s1", title: "Bake bread", note: "sourdough", memberId: "m1", now }).list;
  list = toggleSomedayVote(list, "s1", "m2");
  const view = guestSomedayView(list);
  assert.deepEqual(Object.keys(view[0]).sort(), ["addedAt", "costBand", "doneAt", "doneNote", "id", "kind", "note", "title", "voteCount", "wishDate"]);
  assert.equal(view[0].voteCount, 1);
  assert.equal(JSON.stringify(view).includes("m1"), false);
  assert.equal(JSON.stringify(view).includes("m2"), false);
});

import { normalizeWorkspaceState } from "../lib/planner.js";
import { guestView } from "../lib/guests.js";

test("the group keeps its Someday list, and a group with none stays unchanged", () => {
  const base = normalizeWorkspaceState({ name: "Crew", members: [{ id: "m1", name: "Ana" }] });
  assert.equal(base.someday, undefined, "no list is stored when there are no items");
  const withList = normalizeWorkspaceState({ ...base, someday: [{ id: "s1", title: "Kayak", addedBy: "m1", votes: ["m1"] }] });
  assert.equal(withList.someday[0].title, "Kayak");
  assert.deepEqual(withList.someday[0].votes, ["m1"]);
});

test("guests get the Someday titles and counts from the group, with no member ids", () => {
  const state = normalizeWorkspaceState({
    name: "Crew",
    members: [{ id: "m1", name: "Ana" }],
    someday: [{ id: "s1", title: "Kayak", addedBy: "m1", votes: ["m1", "m2"], archived: false }, { id: "s2", title: "Old", addedBy: "m1", votes: [], archived: true }],
  });
  const guest = guestView(state);
  assert.equal(guest.someday.length, 1, "archived items are left out");
  assert.equal(guest.someday[0].voteCount, 2);
  const text = JSON.stringify(guest.someday);
  assert.equal(text.includes("addedBy"), false);
  assert.equal(text.includes("votes"), false);
});

test("an item can carry one of the bucket kinds; an unknown kind is dropped", () => {
  const kinds = BUCKET_KINDS.map((kind) => kind.key);
  assert.deepEqual(kinds, ["place", "film", "book", "restaurant", "concert", "experience", "skill", "game", "dream"]);
  const ok = addSomeday([], { id: "s1", title: "Pottery class", kind: "skill", memberId: "m1", now });
  assert.equal(ok.item.kind, "skill");
  const bad = normalizeSomeday([{ id: "s2", title: "Mystery", kind: "spaceship", addedBy: "m1", votes: [] }]);
  assert.equal(bad[0].kind, "");
});

test("an item can carry an optional wish date and cost band; bad values are dropped", () => {
  const { item } = addSomeday([], { id: "s9", title: "Yosemite", wishDate: "2027-06-01", costBand: "$$", memberId: "m1", now });
  assert.equal(item.wishDate, "2027-06-01");
  assert.equal(item.costBand, "$$");
  assert.deepEqual(COST_BANDS, ["$", "$$", "$$$", "$$$$"]);
  const bad = normalizeSomeday([{ id: "s10", title: "Bad", wishDate: "June", costBand: "$$$$$", addedBy: "m1", votes: [] }]);
  assert.equal(bad[0].wishDate, "");
  assert.equal(bad[0].costBand, "");
});

test("reopening a done item clears its done mark; archived items can't be reopened", () => {
  let list = addSomeday([], { id: "s1", title: "Sail", memberId: "m1", now }).list;
  list = markSomedayDone(list, "s1", now);
  assert.ok(list[0].doneAt);
  list = reopenSomeday(list, "s1");
  assert.equal(list[0].doneAt, "");
  list = markSomedayDone(list, "s1", now);
  list = archiveSomeday(list, "s1", { memberId: "m1", ownerId: "m1" }).list;
  assert.equal(reopenSomeday(list, "s1")[0].doneAt, now);
});

test("ranking puts open items by votes first, then done items by most recent", () => {
  let list = [];
  list = addSomeday(list, { id: "a", title: "Alpha", memberId: "m1", now: "2026-01-01T00:00:00.000Z" }).list;
  list = addSomeday(list, { id: "b", title: "Bravo", memberId: "m1", now: "2026-01-02T00:00:00.000Z" }).list;
  list = addSomeday(list, { id: "c", title: "Charlie", memberId: "m1", now: "2026-01-03T00:00:00.000Z" }).list;
  list = toggleSomedayVote(list, "c", "m1");
  list = toggleSomedayVote(list, "c", "m2");
  list = toggleSomedayVote(list, "b", "m1");
  list = markSomedayDone(list, "a", "2026-02-01T00:00:00.000Z");
  list = addSomeday(list, { id: "d", title: "Delta", memberId: "m1", now: "2026-01-04T00:00:00.000Z" }).list;
  list = markSomedayDone(list, "d", "2026-03-01T00:00:00.000Z");
  assert.deepEqual(rankSomeday(list).map((item) => item.id), ["c", "b", "d", "a"]);
  assert.deepEqual(guestSomedayView(list).map((item) => item.id), ["c", "b", "d", "a"]);
});

test("a done item takes a short how-it-went note; guests see it; reopening clears it", () => {
  const { list: added, item } = addSomeday([], { id: "s-ferry", title: "Ferry to the islands", memberId: "m-alexi", now });
  const id = item.id;
  const done = markSomedayDone(added, id, "2026-12-24T09:00:00.000Z");
  const noted = addSomedayEvidence(done, id, "  Sunny, the cafe was open  ");
  assert.equal(noted[0].doneNote, "Sunny, the cafe was open", "trimmed and kept");
  assert.equal(guestSomedayView(noted)[0].doneNote, "Sunny, the cafe was open");
  assert.equal(reopenSomeday(noted, id)[0].doneNote, "", "reopening clears the note");
  assert.equal(addSomedayEvidence(noted, id, "   ")[0].doneNote, "", "empty text clears it");
});

test("only a done, unarchived item takes a note; an open item keeps none", () => {
  const { list: added, item } = addSomeday([], { id: "s-sail", title: "Learn to sail", memberId: "m-alexi", now });
  const id = item.id;
  assert.equal(addSomedayEvidence(added, id, "Went")[0].doneNote, "", "not done yet");
  const done = markSomedayDone(added, id, "2026-12-24T09:00:00.000Z");
  const archived = archiveSomeday(done, id, { memberId: "m-alexi", ownerId: "m-alexi" });
  assert.equal(addSomedayEvidence(archived.list, id, "Went")[0].doneNote, "", "archived items take no note");
});

test("a stored note on an item that is not done is dropped when the list is read", () => {
  const [item] = normalizeSomeday([{ id: "x1", title: "Hike", addedAt: now, doneNote: "stale" }]);
  assert.equal(item.doneNote, "");
});
