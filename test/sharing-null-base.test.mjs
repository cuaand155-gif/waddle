import { test } from "node:test";
import assert from "node:assert/strict";
import { mergeSharingEdits, normalizeSharing } from "../lib/sharing.js";

const at = (iso) => ({ updatedAt: iso });

// A device that loaded before the account had a sharing row (base null) must not write its defaults over a later choice.
test("sharing: with no base, untouched defaults do not undo choices another device saved", () => {
  const remote = normalizeSharing({ friends: "nothing", groups: "some", ...at("2026-12-25T10:00:00Z") });
  const local = normalizeSharing({ friends: "busy", groups: "busy", ...at("2026-12-25T09:00:00Z") });
  const merged = mergeSharingEdits(null, local, remote);
  assert.equal(merged.friends, "nothing");
  assert.equal(merged.groups, "some");
});

test("sharing: with no base, a setting this device moved away from the default still goes out", () => {
  const remote = normalizeSharing({ friends: "busy", groups: "some", ...at("2026-12-25T10:00:00Z") });
  const local = normalizeSharing({ friends: "all", groups: "busy", ...at("2026-12-25T09:00:00Z") });
  const merged = mergeSharingEdits(null, local, remote);
  assert.equal(merged.friends, "all");
  assert.equal(merged.groups, "some");
});

test("sharing: with no account row, this device's copy is what gets saved", () => {
  const local = normalizeSharing({ friends: "nothing", ...at("2026-12-25T09:00:00Z") });
  assert.equal(mergeSharingEdits(null, local, null).friends, "nothing");
});

test("sharing: when both devices changed the same setting, the more private level wins", () => {
  const base = normalizeSharing({ friends: "busy", ...at("2026-12-25T08:00:00Z") });
  const mine = normalizeSharing({ ...base, friends: "all", ...at("2026-12-25T09:00:00Z") });
  const remote = normalizeSharing({ ...base, friends: "some", ...at("2026-12-25T09:30:00Z") });
  assert.equal(mergeSharingEdits(base, mine, remote).friends, "some");
  assert.equal(mergeSharingEdits(base, remote, mine).friends, "some");
});

test("sharing: turning sharing off on one device survives an old device's unrelated edit", () => {
  const base = normalizeSharing({ friends: "busy", groups: "busy", ...at("2026-12-25T08:00:00Z") });
  // The other device turned friends off.
  const remote = normalizeSharing({ ...base, friends: "nothing", ...at("2026-12-25T09:00:00Z") });
  // This device is old and only picked an event to share.
  const oldDevice = normalizeSharing({ ...base, picked: ["Dentist"], ...at("2026-12-25T08:30:00Z") });
  const merged = mergeSharingEdits(base, oldDevice, remote);
  assert.equal(merged.friends, "nothing");
  assert.deepEqual(merged.picked, oldDevice.picked);
  assert.equal(merged.picked.length, 1);
});

test("sharing: a person's override changed on both devices keeps the more private one", () => {
  const base = normalizeSharing({ friends: "busy", perFriend: { ann: "busy" }, ...at("2026-12-25T08:00:00Z") });
  const mine = normalizeSharing({ ...base, perFriend: { ann: "all" }, ...at("2026-12-25T09:00:00Z") });
  const remote = normalizeSharing({ ...base, perFriend: { ann: "nothing" }, ...at("2026-12-25T09:10:00Z") });
  assert.equal(mergeSharingEdits(base, mine, remote).perFriend.ann, "nothing");
});
