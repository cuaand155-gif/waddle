import { test } from "node:test";
import assert from "node:assert/strict";
import { singleFlight } from "../lib/single-flight.js";
import { applyRsvp } from "../lib/hangout.js";

const tick = () => new Promise((resolve) => setTimeout(resolve, 5));

test("a double tap on the same call runs the handler once and gives both callers one result", async () => {
  let runs = 0;
  const save = singleFlight(async (answer) => {
    runs += 1;
    await tick();
    return `saved ${answer}`;
  });
  const first = save("yes");
  const second = save("yes");
  assert.equal(runs, 1);
  assert.equal(await first, "saved yes");
  assert.equal(await second, "saved yes");
});

test("a different call while one is saving still runs", async () => {
  let runs = 0;
  const save = singleFlight(async (answer) => {
    runs += 1;
    await tick();
    return answer;
  });
  await Promise.all([save("yes"), save("no")]);
  assert.equal(runs, 2);
});

test("once the first call finishes, the same call runs again", async () => {
  let runs = 0;
  const save = singleFlight(async () => {
    runs += 1;
  });
  await save();
  await save();
  assert.equal(runs, 2);
});

test("the handler runs synchronously, so a form submit can cancel its default action first", () => {
  let prevented = false;
  const submit = singleFlight((event) => {
    event.preventDefault();
    prevented = true;
  });
  submit({ preventDefault() {} });
  assert.equal(prevented, true);
});

test("a skipped form submit still cancels the browser's own submit", async () => {
  let cancelled = 0;
  const event = () => ({ preventDefault: () => (cancelled += 1) });
  const submit = singleFlight(async (e) => {
    e.preventDefault();
    await tick();
  }, () => "submit");
  const first = submit(event());
  submit(event());
  await first;
  assert.equal(cancelled, 2);
});

const occurrence = { start: new Date("2026-12-27T19:00:00Z") };

test("a double tap on Yes: two saves in a row undo each other, one save does not", async () => {
  // Each tap reads the answer as it is when its save runs, as the app's save queue does.
  const apply = (plan, answer) => ({ id: "p1", rsvp: applyRsvp(plan, occurrence, "ana", answer) });
  const run = (plan, answer) => apply(plan, answer);

  // Without the guard: both taps run, so the second one sees Yes and clears it.
  let plan = { id: "p1" };
  plan = run(plan, "yes");
  plan = run(plan, "yes");
  assert.deepEqual(plan.rsvp.answers, {}, "the unguarded double tap clears the answer");

  // With the guard: the second tap is the same call while the first is saving, so it does not run.
  let saved = { id: "p1" };
  const tap = singleFlight(async (answer) => {
    await tick();
    saved = run(saved, answer);
  });
  await Promise.all([tap("yes"), tap("yes")]);
  assert.equal(saved.rsvp.answers.ana, "yes");
});

test("a failed save releases the key, so the next tap saves", async () => {
  let runs = 0;
  const save = singleFlight(async () => {
    runs += 1;
    if (runs === 1) throw new Error("offline");
  });
  await assert.rejects(save());
  await save();
  assert.equal(runs, 2);
});

test("a save that hangs releases the key after maxMs, so a retry is not blocked", async () => {
  let runs = 0;
  const save = singleFlight(() => {
    runs += 1;
    return new Promise(() => {});
  }, () => "yes", 20);
  save();
  save();
  assert.equal(runs, 1);
  await tick();
  await new Promise((resolve) => setTimeout(resolve, 40));
  save();
  assert.equal(runs, 2);
});
