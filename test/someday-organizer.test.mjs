import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeSomeday, setSomedayOrganizer, mergeSomedayOrganizers, addSomeday } from "../lib/someday.js";

const ids = { a: "m_aaaaaaaa", b: "m_bbbbbbbb", idea: "someday_1a2b3c4d" };
const now = "2026-12-24T12:00:00.000Z";

function list() {
  return addSomeday([], { id: ids.idea, title: "Ski weekend", memberId: ids.a, now }).list;
}

test("only an organizer can pick the organizer of an idea", () => {
  assert.match(setSomedayOrganizer(list(), ids.idea, ids.b, false).error, /Only an organizer/);
  const set = setSomedayOrganizer(list(), ids.idea, ids.b, true);
  assert.equal(set.list[0].organizerId, ids.b);
  assert.equal(setSomedayOrganizer(set.list, ids.idea, "", true).list[0].organizerId, "");
});

test("a bad member id or a missing or archived idea is refused", () => {
  assert.match(setSomedayOrganizer(list(), ids.idea, "not an id!", true).error, /Bad member id/);
  assert.match(setSomedayOrganizer(list(), "someday_zzzzzzzz", ids.b, true).error, /gone/);
  const archived = list().map((item) => ({ ...item, archived: true }));
  assert.match(setSomedayOrganizer(archived, ids.idea, ids.b, true).error, /gone/);
});

test("a member who cannot organize keeps the stored organizer on save", () => {
  const stored = setSomedayOrganizer(list(), ids.idea, ids.b, true).list;
  const sent = stored.map((item) => ({ ...item, organizerId: "" }));
  assert.equal(mergeSomedayOrganizers(stored, sent, false)[0].organizerId, ids.b);
  assert.equal(mergeSomedayOrganizers(stored, sent, true)[0].organizerId, "");
});

test("a new item from a member who cannot organize gets no organizer", () => {
  const added = [...list(), { id: "someday_9z9z9z9z", title: "Pottery", addedBy: ids.b, addedAt: now, votes: [], organizerId: ids.a }];
  const merged = mergeSomedayOrganizers([], added, false);
  assert.equal(merged.find((item) => item.id === "someday_9z9z9z9z").organizerId, "");
});

test("a stored organizer id that is not a member id is dropped on read", () => {
  const [item] = normalizeSomeday([{ id: ids.idea, title: "Ski", addedBy: ids.a, addedAt: now, organizerId: "<script>" }]);
  assert.equal(item.organizerId, "");
});
