import { test } from "node:test";
import assert from "node:assert/strict";
import { createInvite, hashInviteToken, redeemDecision, INVITE_MESSAGES } from "../lib/invites.js";

const NOW = Date.parse("2026-12-21T12:00:00Z");

test("a new invite has a random code, a hash and a seven day expiry", async () => {
  const a = await createInvite({ now: NOW });
  const b = await createInvite({ now: NOW });
  assert.notEqual(a.token, b.token);
  assert.match(a.token, /^[A-Za-z0-9_-]{30,}$/);
  assert.equal(a.tokenHash, await hashInviteToken(a.token));
  assert.notEqual(a.tokenHash, a.token);
  assert.equal(a.expiresAt, "2026-12-28T12:00:00.000Z");
});

test("hashing is stable and different codes never share a hash", async () => {
  assert.equal(await hashInviteToken("abc"), await hashInviteToken("abc"));
  assert.notEqual(await hashInviteToken("abc"), await hashInviteToken("abd"));
  assert.match(await hashInviteToken("abc"), /^[0-9a-f]{64}$/);
});

test("redeem decisions: ok, used, expired, self, signed out, missing", () => {
  const invite = { inviterId: "u1", redeemedAt: null, expiresAt: "2026-12-28T12:00:00.000Z" };
  assert.equal(redeemDecision({ invite, inviterId: "u1", callerId: "u2", now: NOW }), "ok");
  assert.equal(redeemDecision({ invite: { ...invite, redeemedAt: "2026-12-22T00:00:00Z" }, inviterId: "u1", callerId: "u2", now: NOW }), "used");
  assert.equal(redeemDecision({ invite, inviterId: "u1", callerId: "u2", now: Date.parse("2026-12-29T00:00:00Z") }), "expired");
  assert.equal(redeemDecision({ invite, inviterId: "u1", callerId: "u1", now: NOW }), "self");
  assert.equal(redeemDecision({ invite, inviterId: "u1", callerId: null, now: NOW }), "signed-out");
  assert.equal(redeemDecision({ invite: null, inviterId: "u1", callerId: "u2", now: NOW }), "missing");
  assert.equal(redeemDecision({ invite: { ...invite, inviterId: "u9" }, inviterId: "u1", callerId: "u2", now: NOW }), "missing");
});

test("every decision has a message that names no contact details", () => {
  for (const text of Object.values(INVITE_MESSAGES)) {
    assert.doesNotMatch(text, /@|\+\d|\d{5,}/);
  }
});

import { createFriendInvite, redeemFriendInvite } from "../lib/invites.js";

test("the database only ever gets the hash of a code", async () => {
  const rows = [];
  const client = { from: () => ({ insert: async (row) => (rows.push(row), { error: null }) }) };
  const { token } = await createFriendInvite(client, "u1", { now: NOW });
  assert.equal(rows[0].inviter_id, "u1");
  assert.equal(rows[0].token_hash, await hashInviteToken(token));
  assert.equal(JSON.stringify(rows[0]).includes(token), false);
});

test("redeeming sends the hash and returns the friendly message", async () => {
  let sent;
  const client = { rpc: async (name, args) => (sent = { name, args }, { data: "used", error: null }) };
  const out = await redeemFriendInvite(client, "abc");
  assert.equal(sent.name, "redeem_friend_invite");
  assert.equal(sent.args.p_token_hash, await hashInviteToken("abc"));
  assert.equal(out.result, "used");
  assert.match(out.message, /already been used/);
});

import { codeFromInput, inviteLinkFrom } from "../lib/invites.js";

test("the share link carries the code in ?fi= and reads back", async () => {
  const { token } = await createInvite({ now: NOW });
  const link = inviteLinkFrom(token, "https://waddle-cuacua.vercel.app/");
  assert.equal(link, `https://waddle-cuacua.vercel.app/?fi=${token}`);
  assert.equal(codeFromInput(link), token);
  assert.equal(codeFromInput(token), token);
  assert.equal(codeFromInput(`  ${token}  `), token);
});

test("junk input is never taken as a code", () => {
  assert.equal(codeFromInput(""), null);
  assert.equal(codeFromInput("hello"), null);
  assert.equal(codeFromInput("https://example.com/?fi=short"), null);
  assert.equal(codeFromInput("https://example.com/?fi=" + "a".repeat(80)), null);
  assert.equal(codeFromInput("not a link but has spaces in it here"), null);
});

test("the shared link carries the code, and a pasted link or bare code reads back to the same code", async () => {
  const { inviteLinkFrom, codeFromInput, INVITE_PARAM } = await import("../lib/invites.js");
  const code = "abcdefghijklmnopqrstuvwx";
  const link = inviteLinkFrom(code, "https://waddle-cuacua.vercel.app/");
  assert.equal(link, `https://waddle-cuacua.vercel.app/?${INVITE_PARAM}=${code}`);
  assert.equal(codeFromInput(link), code);
  assert.equal(codeFromInput(code), code);
  assert.equal(codeFromInput("short"), null, "too short is not a code");
  assert.equal(codeFromInput("drop table; --"), null, "junk never reaches the database");
});
