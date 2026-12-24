import test from "node:test";
import assert from "node:assert/strict";
import { readWatchNight, readWatchNightText, watchNightPreview } from "../lib/watch-night.js";

const good = () => ({
  app: "Closing Credits",
  format: "matinee.watch-night",
  version: 1,
  exportedAt: "2026-12-24T00:00:00.000Z",
  screening: { date: "2026-12-31", time: "19:30" },
  ideas: [{ name: "  Alien ", year: 1979, votes: 3 }, { name: "Heat" }],
  notes: "private, must be dropped",
});

test("a good night reads, trims names, drops unknown fields and defaults votes", () => {
  const result = readWatchNight(good());
  assert.equal(result.ok, true);
  assert.deepEqual(result.night, { date: "2026-12-31", time: "19:30", ideas: [{ name: "Alien", year: 1979, votes: 3 }, { name: "Heat", year: null, votes: 0 }] });
  assert.equal("notes" in result.night, false);
});

test("wrong format, wrong version and a sent-as-text file are refused", () => {
  assert.equal(readWatchNight({ ...good(), format: "tablemate-winner" }).ok, false);
  assert.equal(readWatchNight({ ...good(), version: 2 }).ok, false);
  assert.equal(readWatchNightText("not json").ok, false);
});

test("the date must be a real date and the time a clock time", () => {
  assert.equal(readWatchNight({ ...good(), screening: { date: "2026-02-30", time: "19:30" } }).ok, false);
  assert.equal(readWatchNight({ ...good(), screening: { date: "2026-12-31", time: "7pm" } }).ok, false);
});

test("at most twelve films, and names and votes are checked", () => {
  const thirteen = Array.from({ length: 13 }, (_, i) => ({ name: `Film ${i}` }));
  assert.equal(readWatchNight({ ...good(), ideas: thirteen }).ok, false);
  assert.equal(readWatchNight({ ...good(), ideas: [{ name: "" }] }).ok, false);
  assert.equal(readWatchNight({ ...good(), ideas: [{ name: "X", votes: -1 }] }).ok, false);
  assert.equal(readWatchNight({ ...good(), ideas: [{ name: "X", year: 1700 }] }).ok, false);
});

test("the preview lists the night before anything is added", () => {
  const { night } = readWatchNight(good());
  assert.deepEqual(watchNightPreview(night), ["Screening: 2026-12-31 at 19:30", "Alien (1979): 3 votes", "Heat: 0 votes"]);
});
