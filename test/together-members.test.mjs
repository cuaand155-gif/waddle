import test from "node:test";
import assert from "node:assert/strict";
import { leaveTogether, removeTogetherMember, revokeTogetherInvite } from "../lib/together-members.js";

const NOW = Date.parse("2026-12-24T12:00:00.000Z");
const space = () => ({
  id: "s1",
  ownerId: "a",
  members: [
    { id: "a", joinedAt: "2026-01-01T00:00:00.000Z" },
    { id: "b", joinedAt: "2026-02-01T00:00:00.000Z" },
    { id: "c", joinedAt: "2026-03-01T00:00:00.000Z" },
  ],
  invites: [{ id: "i1", expiresAt: "2027-01-01T00:00:00.000Z" }],
});

test("a member leaves and the others stay; their open invites expire", () => {
  const result = leaveTogether(space(), "c", NOW);
  assert.equal(result.outcome, "left");
  assert.deepEqual(result.space.members.map((m) => m.id), ["a", "b"]);
  assert.equal(result.space.ownerId, "a");
  assert.equal(Date.parse(result.space.invites[0].expiresAt), NOW);
});

test("the owner leaves: the role goes to the longest-standing member", () => {
  const result = leaveTogether(space(), "a", NOW);
  assert.equal(result.outcome, "ownership_moved");
  assert.equal(result.space.ownerId, "b");
});

test("the last member leaving deletes the space", () => {
  const alone = { ...space(), members: [{ id: "a", joinedAt: "2026-01-01T00:00:00.000Z" }] };
  assert.deepEqual(leaveTogether(alone, "a", NOW), { space: null, outcome: "group_deleted" });
});

test("someone who is not in the space gets not_a_member", () => {
  assert.equal(leaveTogether(space(), "zed", NOW).outcome, "not_a_member");
});

test("only the owner can revoke an invite, and revoking expires it", () => {
  assert.match(revokeTogetherInvite(space(), "i1", "b", NOW).error, /owner/);
  const ok = revokeTogetherInvite(space(), "i1", "a", NOW);
  assert.equal(ok.error, "");
  assert.equal(Date.parse(ok.space.invites[0].expiresAt), NOW);
});

test("the owner removes a member, but not themselves", () => {
  assert.match(removeTogetherMember(space(), "b", "b", NOW).error, /owner/);
  assert.match(removeTogetherMember(space(), "a", "a", NOW).error, /Leave/);
  const ok = removeTogetherMember(space(), "b", "a", NOW);
  assert.deepEqual(ok.space.members.map((m) => m.id), ["a", "c"]);
  assert.equal(Date.parse(ok.space.invites[0].expiresAt), NOW);
});
