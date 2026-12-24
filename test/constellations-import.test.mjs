import { test } from "node:test";
import assert from "node:assert/strict";
import { IMPORT_LIMITS, previewConstellationsImport, readConstellationsExport, readConstellationsText } from "../lib/constellations-import.js";

const block = (start, end) => ({ start, end });
const good = () => ({
  app: "constellations", version: 1, exportedAt: "2026-12-24T12:00:00Z", timeZone: "America/Toronto",
  people: [
    { ref: "a1", busy: [block("2026-12-26T14:00:00Z", "2026-12-26T15:00:00Z"), block("2026-12-25T13:00:00Z", "2026-12-25T14:00:00Z")] },
    { ref: "b2", busy: [] },
  ],
});

test("a good export is read, busy blocks are sorted, and a preview counts them", () => {
  const result = readConstellationsExport(good());
  assert.equal(result.ok, true);
  assert.equal(result.export.people[0].busy[0].start, "2026-12-25T13:00:00Z");
  assert.deepEqual(previewConstellationsImport(result), { people: 2, blocks: 2, timeZone: "America/Toronto", exportedAt: "2026-12-24T12:00:00Z" });
});

test("extra fields such as names, places and notes are dropped", () => {
  const value = good();
  value.people[0].name = "Sam";
  value.people[0].busy[0].title = "Dentist";
  value.people[0].busy[0].place = "Clinic";
  value.notes = "private";
  const result = readConstellationsExport(value);
  assert.equal(result.ok, true);
  assert.deepEqual(Object.keys(result.export.people[0]).sort(), ["busy", "ref"]);
  assert.deepEqual(Object.keys(result.export.people[0].busy[0]).sort(), ["end", "start"]);
});

test("the app, the version and the export time are checked", () => {
  assert.equal(readConstellationsExport({ ...good(), app: "other" }).ok, false);
  assert.equal(readConstellationsExport({ ...good(), version: 2 }).ok, false);
  assert.equal(readConstellationsExport({ ...good(), exportedAt: "yesterday" }).ok, false);
  assert.equal(readConstellationsExport({ ...good(), timeZone: "" }).ok, false);
});

test("a block must have valid times, end after start, and be at most two weeks long", () => {
  const bad = (blocks) => { const value = good(); value.people[0].busy = blocks; return readConstellationsExport(value).ok; };
  assert.equal(bad([block("2026-12-26T15:00:00Z", "2026-12-26T14:00:00Z")]), false);
  assert.equal(bad([block("nope", "2026-12-26T14:00:00Z")]), false);
  assert.equal(bad([block("2026-12-01T00:00:00Z", "2026-12-20T00:00:00Z")]), false);
  assert.equal(bad([block("2026-12-26T14:00:00", "2026-12-26T15:00:00Z")]), false);
});

test("refs must be present and not repeated", () => {
  const value = good();
  value.people[1].ref = "a1";
  assert.equal(readConstellationsExport(value).ok, false);
  const empty = good();
  empty.people[0].ref = "  ";
  assert.equal(readConstellationsExport(empty).ok, false);
});

test("the people and block counts are capped", () => {
  const many = good();
  many.people = Array.from({ length: IMPORT_LIMITS.people + 1 }, (_, i) => ({ ref: `p${i}`, busy: [] }));
  assert.equal(readConstellationsExport(many).ok, false);
  const busy = good();
  busy.people[0].busy = Array.from({ length: IMPORT_LIMITS.blocksPerPerson + 1 }, () => block("2026-12-26T14:00:00Z", "2026-12-26T15:00:00Z"));
  assert.equal(readConstellationsExport(busy).ok, false);
});

test("text is size-limited, parsed and checked", () => {
  assert.equal(readConstellationsText(JSON.stringify(good())).ok, true);
  assert.equal(readConstellationsText("{").ok, false);
  assert.equal(readConstellationsText("x".repeat(200 * 1024 + 1)).ok, false);
  assert.equal(readConstellationsText(7).ok, false);
});
