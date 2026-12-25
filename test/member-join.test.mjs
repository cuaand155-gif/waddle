// A signed-in person who opens an invite link joins as themselves (a member),
// with the account id recorded on their row; a locked group refuses a
// non-member; a guest still joins with just a name. The rules live in
// lib/membership.js (joinAsAccount) and api/workspace.js (member-join).
import test from "node:test";
import assert from "node:assert/strict";

import { joinAsAccount, resolveMembership } from "../lib/membership.js";
import { newInviteCode, newGuestToken } from "../lib/guests.js";
import { normalizeWorkspaceState } from "../lib/planner.js";
import workspaceHandler from "../api/workspace.js";
import { createFakeSupabase, installFakeSupabase } from "../scripts/fake-supabase.mjs";

const ALEXI_ID = "11111111-1111-1111-1111-111111111111";
const SAM_ID = "22222222-2222-2222-2222-222222222222";
const JORDAN_ID = "33333333-3333-3333-3333-333333333333";
const ALEXI = { authorization: "Bearer fake-token" };
const SAM = { authorization: "Bearer fake-token-sam" };
const JORDAN = { authorization: "Bearer fake-token-jordan" };
const SLUG = "book-club-ab2cd";

const user = (id, email) => ({ id, email });

/** A group owned by Alexi, with a live invite code and Alexi as its only member. */
function group(code = newInviteCode(), extra = {}) {
  return normalizeWorkspaceState({
    name: "Book club",
    ownerId: ALEXI_ID,
    invite: { code, revoked: false, createdAt: "2026-09-01T10:00:00.000Z" },
    members: [{ id: "member_alexi01", name: "Alexi", userId: ALEXI_ID, email: "alexi@example.com", busy: [], weekly: [] }],
    ...extra,
  });
}

function mockResponse() {
  const captured = { status: null, body: null };
  return {
    captured,
    setHeader() {},
    status(code) {
      captured.status = code;
      return this;
    },
    json(body) {
      captured.body = body;
      return this;
    },
  };
}

function api(t, state) {
  const fake = createFakeSupabase({ tables: { workspaces: [{ slug: SLUG, updated_at: "2026-09-26T10:00:00.000Z", state }] } });
  t.after(installFakeSupabase(fake));
  const call = async (method, { headers = {}, body } = {}) => {
    const response = mockResponse();
    await workspaceHandler({ method, query: { slug: SLUG }, headers, body }, response);
    return response.captured;
  };
  const stored = () => fake.db.workspaces.find((row) => row.slug === SLUG).state;
  return { call, stored };
}

/* ------------------------------------------------------------ the rule */

test("joinAsAccount: a new member row carries the account's user id and email, and never makes the joiner the owner", () => {
  const before = group();
  const { state, memberId, action } = joinAsAccount(before, {
    user: user(SAM_ID, "Sam@Example.com"),
    name: "  Sam   Rivera ",
    createId: () => "member_samxx001",
    now: new Date("2026-09-27T12:00:00.000Z"),
  });
  assert.equal(action, "create");
  assert.equal(memberId, "member_samxx001");
  const row = state.members.find((member) => member.id === memberId);
  assert.equal(row.userId, SAM_ID, "the account id is recorded");
  assert.equal(row.email, "sam@example.com");
  assert.equal(row.name, "Sam Rivera");
  assert.equal(row.guest, undefined, "a member is not a guest");
  assert.equal(row.pending, false);
  assert.equal(state.ownerId, ALEXI_ID, "joining does not change who manages the group");
  assert.equal(before.members.length, 1, "the input is not mutated");
  assert.equal(state.activity[0].message, "Sam Rivera joined");
});

test("joinAsAccount: a second join by the same account is the same member, not a second row", () => {
  const once = joinAsAccount(group(), { user: user(SAM_ID, "sam@example.com"), name: "Sam", createId: () => "member_samxx001" });
  const again = joinAsAccount(once.state, { user: user(SAM_ID, "sam@example.com"), name: "Sam", createId: () => "member_other99" });
  assert.equal(again.action, "reuse");
  assert.equal(again.memberId, "member_samxx001");
  assert.equal(again.state.members.length, 2);
});

test("joinAsAccount: a pending invite addressed to the account's email is claimed, not duplicated", () => {
  const pending = group(undefined, { members: [...group().members, { id: "member_pend001", name: "Sam", email: "sam@example.com", pending: true, busy: [], weekly: [] }] });
  assert.equal(resolveMembership({ members: pending.members, user: user(SAM_ID, "sam@example.com") }).action, "claim");
  const { state, memberId, action } = joinAsAccount(pending, { user: user(SAM_ID, "sam@example.com"), name: "Samantha", createId: () => "member_unused1" });
  assert.equal(action, "claim");
  assert.equal(memberId, "member_pend001");
  assert.equal(state.members.length, 2);
  const row = state.members.find((member) => member.id === "member_pend001");
  assert.equal(row.userId, SAM_ID);
  assert.equal(row.pending, false);
  assert.equal(row.name, "Samantha");
});

test("joinAsAccount: a new member's id comes from the server, not the browser", () => {
  const { state, memberId } = joinAsAccount(group(), { user: user(SAM_ID, "sam@example.com"), name: "Sam", createId: () => "member_server01" });
  assert.equal(memberId, "member_server01");
  assert.equal(state.members.find((member) => member.userId === SAM_ID).id, "member_server01");
});

/* ------------------------------------------------------------- the API */

test("API: a signed-in visitor who is not in the group is offered a member join; a guest pass or none is not", async (t) => {
  const code = "M".repeat(24);
  const { call } = api(t, group(code));

  const signedIn = await call("GET", { headers: { ...SAM, "x-waddle-invite": code } });
  assert.equal(signedIn.status, 200);
  assert.equal(signedIn.body.join.memberOffer, true, "the page may offer Join as <name>");
  assert.equal(signedIn.body.guest, undefined, "nothing is joined by just looking");
  assert.ok(!JSON.stringify(signedIn.body).includes("alexi@example.com"), "no member emails leak");

  const anonymous = await call("GET", { headers: { "x-waddle-invite": code } });
  assert.equal(anonymous.status, 200);
  assert.equal(anonymous.body.join.memberOffer, undefined, "a visitor without an account is only offered the guest name");
});

test("API: member-join records the signed-in account's id on a new row, and the next visit opens the group with no join step", async (t) => {
  const code = "M".repeat(24);
  const { call, stored } = api(t, group(code));

  const joined = await call("POST", { headers: SAM, body: { action: "member-join", invite: code, name: "Sam Rivera" } });
  assert.equal(joined.status, 201);
  const sam = stored().members.find((member) => member.userId === SAM_ID);
  assert.ok(sam, "the row carries Sam's user id");
  assert.equal(sam.guest, undefined);
  assert.equal(stored().guests, undefined, "no guest pass was made");
  assert.equal(joined.body.member.id, sam.id);
  assert.equal(joined.body.state.members.length, 2, "the answer is the member view of the group");
  assert.ok(!JSON.stringify(joined.body).includes("hash"), "no guest token hashes");

  const again = await call("POST", { headers: SAM, body: { action: "member-join", invite: code, name: "Sam Rivera" } });
  assert.equal(again.status, 200, "a second join is not a second member");
  assert.equal(stored().members.length, 2, "Alexi and Sam, and nobody else");

  const visit = await call("GET", { headers: { ...SAM, "x-waddle-invite": code } });
  assert.equal(visit.status, 200);
  assert.equal(visit.body.join, undefined, "a member gets the whole group, not the join card");
  assert.equal(visit.body.state.members.length, 2);
});

test("API: a locked group refuses a join by a non-member, and the row is not changed", async (t) => {
  const code = "L".repeat(24);
  const { call, stored } = api(t, group(code, { settings: { locked: true } }));
  const before = JSON.stringify(stored());

  const peek = await call("GET", { headers: { ...JORDAN, "x-waddle-invite": code } });
  assert.equal(peek.status, 403, "a locked group shows nobody the join card");
  assert.equal(peek.body.locked, true);
  assert.equal(peek.body.join, undefined);

  const refused = await call("POST", { headers: JORDAN, body: { action: "member-join", invite: code, name: "Jordan" } });
  assert.equal(refused.status, 403);
  assert.equal(refused.body.locked, true);
  assert.equal(JSON.stringify(stored()), before, "the browser cannot add itself to a locked group");

  const anonymous = await call("POST", { body: { action: "member-join", invite: code, name: "Jordan" } });
  assert.equal(anonymous.status, 401, "without an account there is no member join at all");
  assert.equal(JSON.stringify(stored()), before);
});

test("API: a locked group still lets in its members and a pending invite addressed to their email", async (t) => {
  const code = "L".repeat(24);
  const locked = group(code, {
    settings: { locked: true },
    members: [...group().members, { id: "member_pend002", name: "Sam", email: "sam@example.com", pending: true, busy: [], weekly: [] }],
  });
  const { call, stored } = api(t, locked);
  const claimed = await call("POST", { headers: SAM, body: { action: "member-join", invite: code, name: "Sam" } });
  assert.equal(claimed.status, 200, "the pending invite is claimed, as before");
  assert.equal(stored().members.length, 2);
  assert.equal(stored().members.find((member) => member.id === "member_pend002").userId, SAM_ID);
});

test("API: a revoked or new invite link does not admit anyone as a member", async (t) => {
  const code = "R".repeat(24);
  const { call, stored } = api(t, group(code, { invite: { code, revoked: true, createdAt: "2026-09-01T10:00:00.000Z" } }));
  const refused = await call("POST", { headers: SAM, body: { action: "member-join", invite: code, name: "Sam" } });
  assert.equal(refused.status, 403);
  assert.equal(refused.body.inviteRevoked, true);
  assert.equal(stored().members.length, 1);
});

test("API: a member join needs an account and a name, and counts against the join limit", async (t) => {
  const code = "M".repeat(24);
  const { call, stored } = api(t, group(code));
  assert.equal((await call("POST", { headers: SAM, body: { action: "member-join", invite: code, name: "   " } })).status, 400);
  assert.equal((await call("POST", { headers: SAM, body: { action: "member-join", invite: code, name: "x".repeat(200) } })).status, 400);
  assert.equal((await call("POST", { headers: { authorization: "Bearer nope" }, body: { action: "member-join", invite: code, name: "Sam" } })).status, 401);
  assert.equal(stored().members.length, 1);
});

test("API: a guest still joins with just a name, and a signed-in guest keeps the guest path", async (t) => {
  const code = "G".repeat(24);
  const { call, stored } = api(t, group(code));
  const token = newGuestToken();
  const guest = await call("POST", { body: { action: "guest-join", invite: code, token, name: "Casey" } });
  assert.equal(guest.status, 201);
  assert.ok(stored().members.find((member) => member.id === guest.body.guest.memberId).guest);
  assert.equal(stored().members.find((member) => member.id === guest.body.guest.memberId).userId, undefined, "a guest has no account id");
});
