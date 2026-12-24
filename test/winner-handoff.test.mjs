import { test } from "node:test";
import assert from "node:assert/strict";
import { readWinnerHandoff, readWinnerHandoffText, WINNER_MAX_BYTES } from "../lib/winner-handoff.js";

const good = { format: "tablemate-winner", v: 1, placeId: "p-1", placeName: "Noodle Bar", decidedBy: "votes", yes: 3, going: 4 };

test("a good hand-off is read and keeps only the known fields", () => {
  const result = readWinnerHandoff({ ...good, note: "secret", members: ["Sam"] });
  assert.equal(result.ok, true);
  assert.deepEqual(result.handoff, { placeId: "p-1", placeName: "Noodle Bar", decidedBy: "votes", yes: 3, going: 4 });
});

test("an owner's pick is read too, and yes may be zero", () => {
  const result = readWinnerHandoff({ ...good, decidedBy: "owner", yes: 0, going: 0 });
  assert.equal(result.ok, true);
  assert.equal(result.handoff.decidedBy, "owner");
});

test("an unknown format or version is refused", () => {
  assert.equal(readWinnerHandoff({ ...good, format: "other" }).ok, false);
  assert.equal(readWinnerHandoff({ ...good, v: 2 }).ok, false);
  assert.equal(readWinnerHandoff({ ...good, v: "1" }).ok, false);
});

test("a missing, empty or too long place id or name is refused", () => {
  assert.equal(readWinnerHandoff({ ...good, placeId: "" }).ok, false);
  assert.equal(readWinnerHandoff({ ...good, placeId: "x".repeat(201) }).ok, false);
  assert.equal(readWinnerHandoff({ ...good, placeName: "   " }).ok, false);
  assert.equal(readWinnerHandoff({ ...good, placeName: "x".repeat(121) }).ok, false);
  assert.equal(readWinnerHandoff({ ...good, placeName: undefined }).ok, false);
});

test("control characters are removed from the place name", () => {
  const result = readWinnerHandoff({ ...good, placeName: "Noodle\nBar\t" });
  assert.equal(result.ok, true);
  assert.equal(result.handoff.placeName, "NoodleBar");
});

test("decidedBy must be owner or votes", () => {
  assert.equal(readWinnerHandoff({ ...good, decidedBy: "anyone" }).ok, false);
});

test("yes and going must be whole numbers, 0 or more, and yes cannot exceed going", () => {
  assert.equal(readWinnerHandoff({ ...good, yes: 5, going: 4 }).ok, false);
  assert.equal(readWinnerHandoff({ ...good, yes: -1 }).ok, false);
  assert.equal(readWinnerHandoff({ ...good, going: 2.5 }).ok, false);
  assert.equal(readWinnerHandoff({ ...good, yes: "2" }).ok, false);
});

test("a non-object is refused", () => {
  assert.equal(readWinnerHandoff(null).ok, false);
  assert.equal(readWinnerHandoff([good]).ok, false);
  assert.equal(readWinnerHandoff("text").ok, false);
});

test("text is size-limited, parsed and checked", () => {
  assert.equal(readWinnerHandoffText(JSON.stringify(good)).ok, true);
  assert.equal(readWinnerHandoffText("not json").ok, false);
  assert.equal(readWinnerHandoffText("x".repeat(WINNER_MAX_BYTES + 1)).ok, false);
  assert.equal(readWinnerHandoffText(42).ok, false);
});
