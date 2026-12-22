// Walkthrough push features: one-tap RSVP from a push, friend-request push,
// and quorum. Everything runs against the fake database and the fake push
// service (scripts/fake-supabase.mjs); nothing reaches a real push service,
// mail or calendar.

import test from "node:test";
import assert from "node:assert/strict";
import { createDecipheriv, createECDH, hkdfSync, randomBytes } from "node:crypto";
import webpush from "web-push";

import { normalizeQuorum, quorumStatus, quorumText } from "../lib/quorum.js";
import { RSVP_LINK_PATTERN, createRsvpLink, hashRsvpToken, rsvpLinkDecision, rsvpLinkFromRow } from "../lib/rsvp-links.js";
import { normalizeWorkspaceState } from "../lib/planner.js";
import notifyHandler from "../api/notify.js";
import workspaceHandler from "../api/workspace.js";
import cronHandler from "../api/cron.js";
import { FAKE_PUSH_ORIGIN, createFakeSupabase, installFakeSupabase } from "../scripts/fake-supabase.mjs";

const ALEXI = "11111111-1111-1111-1111-111111111111";
const SAM = "22222222-2222-2222-2222-222222222222";
const JORDAN = "33333333-3333-3333-3333-333333333333";
const SLUG = "book-club-ab2cd";
const HOUR = 3600e3;

/** A group: Alexi (owner) proposed Dinner, a time is picked for tomorrow; Sam and Jordan have accounts. */
function group(plan = {}) {
  const chosen = new Date(Date.now() + 30 * HOUR).toISOString();
  return normalizeWorkspaceState({
    name: "Book club",
    ownerId: ALEXI,
    members: [
      { id: "m_alexi", name: "Alexi", userId: ALEXI },
      { id: "m_sam", name: "Sam Rivera", userId: SAM },
      { id: "m_jordan", name: "Jordan Lee", userId: JORDAN },
    ],
    plan: { id: "plan_dinner", activity: "Dinner", location: "Luma", timing: "week", createdBy: "m_alexi", createdAt: new Date(Date.now() - HOUR).toISOString(), chosen, chosenBy: "m_alexi", ...plan },
  });
}

// ---------------------------------------------------------------- the pure rules

test("one-tap links: only a hash is stored, the code is random, and a link is for one person, once, until it expires", async () => {
  const link = await createRsvpLink({ now: Date.parse("2026-12-22T10:00:00Z") });
  assert.match(link.token, RSVP_LINK_PATTERN);
  assert.equal(link.expiresAt, "2026-12-22T22:00:00.000Z", "12 hours");
  assert.notEqual(link.tokenHash, link.token);
  assert.equal(link.tokenHash, await hashRsvpToken(link.token), "the same code always hashes the same way");
  assert.notEqual((await createRsvpLink()).token, link.token);

  const row = { user_id: SAM, slug: SLUG, plan_id: "plan_dinner", member_id: "m_sam", occurrence_at: "2026-12-23T18:00:00.000Z", expires_at: link.expiresAt, used_at: null };
  const stored = rsvpLinkFromRow(row);
  const at = Date.parse("2026-12-22T11:00:00Z");
  assert.equal(rsvpLinkDecision({ link: stored, now: at }), "ok", "a signed-out tap from the notification");
  assert.equal(rsvpLinkDecision({ link: stored, callerId: SAM, now: at }), "ok", "the link's own person");
  assert.equal(rsvpLinkDecision({ link: stored, callerId: JORDAN, now: at }), "other-person", "someone else signed in");
  assert.equal(rsvpLinkDecision({ link: { ...stored, usedAt: "2026-12-22T10:30:00.000Z" }, now: at }), "used");
  assert.equal(rsvpLinkDecision({ link: stored, now: Date.parse("2026-12-22T22:00:01Z") }), "expired");
  assert.equal(rsvpLinkDecision({ link: null, now: at }), "missing");
});

test("quorum: a whole number from 2 to 50, counted from this occurrence's yes answers, a suggestion only", () => {
  assert.equal(normalizeQuorum("4"), 4);
  assert.equal(normalizeQuorum(4), 4);
  for (const bad of ["", "1", "51", "2.5", "many", null, undefined]) assert.equal(normalizeQuorum(bad), null, `${bad} is not a quorum`);

  const members = [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }, { id: "e" }];
  const occurrence = { start: new Date("2026-12-23T18:00:00Z"), end: new Date("2026-12-23T20:00:00Z") };
  const plan = { quorum: 4, rsvp: { at: occurrence.start.toISOString(), answers: { a: "yes", b: "yes", c: "maybe", d: "no" } } };
  assert.deepEqual(quorumStatus(plan, occurrence, members), { going: 2, needed: 4, met: false, remaining: 2 }, "maybe and no don't count");
  assert.equal(quorumText(quorumStatus(plan, occurrence, members)), "2 of 4 needed to go");

  const met = { ...plan, rsvp: { at: occurrence.start.toISOString(), answers: { a: "yes", b: "yes", c: "yes", d: "yes" } } };
  assert.deepEqual(quorumStatus(met, occurrence, members), { going: 4, needed: 4, met: true, remaining: 0 }, "the threshold is inclusive");
  assert.equal(quorumText(quorumStatus(met, occurrence, members)), "Quorum met · 4 of 4 going");

  const nextWeek = { start: new Date("2026-12-30T18:00:00Z") };
  assert.equal(quorumStatus(met, nextWeek, members).going, 0, "a repeat starts again at zero");
  assert.equal(quorumStatus({ ...met, quorum: null }, occurrence, members), null, "no quorum set");
  assert.equal(quorumStatus(met, null, members), null, "no time picked yet");
  assert.equal(quorumText(null), "");
});

test("quorum is kept on a plan only when it is a valid number", () => {
  const plans = (quorum) => normalizeWorkspaceState({ plans: [{ id: "p", activity: "Dinner", quorum }] }).plans;
  assert.equal(plans(4)[0].quorum, 4);
  assert.equal(plans(1)[0].quorum, undefined);
  assert.equal(plans("lots")[0].quorum, undefined);
});

// ------------------------------------------------------------- the push itself

/** A device whose private key the test keeps, so it can read the push as the phone would. */
function device(name) {
  const ecdh = createECDH("prime256v1");
  ecdh.generateKeys();
  const auth = randomBytes(16).toString("base64url");
  return { ecdh, subscription: { endpoint: `${FAKE_PUSH_ORIGIN}/${name}`, keys: { p256dh: ecdh.getPublicKey().toString("base64url"), auth } } };
}

/** Decrypts an aes128gcm Web Push message (RFC 8291) with the device's key. */
function readPush(raw, { ecdh, subscription }) {
  const salt = raw.subarray(0, 16);
  const idLength = raw[20];
  const senderKey = raw.subarray(21, 21 + idLength);
  const sealed = raw.subarray(21 + idLength);
  const shared = ecdh.computeSecret(senderKey);
  const auth = Buffer.from(subscription.keys.auth, "base64url");
  const keyInfo = Buffer.concat([Buffer.from("WebPush: info\0"), ecdh.getPublicKey(), senderKey]);
  const ikm = Buffer.from(hkdfSync("sha256", shared, auth, keyInfo, 32));
  const key = Buffer.from(hkdfSync("sha256", ikm, salt, Buffer.from("Content-Encoding: aes128gcm\0"), 16));
  const nonce = Buffer.from(hkdfSync("sha256", ikm, salt, Buffer.from("Content-Encoding: nonce\0"), 12));
  const decipher = createDecipheriv("aes-128-gcm", key, nonce);
  decipher.setAuthTag(sealed.subarray(-16));
  const plain = Buffer.concat([decipher.update(sealed.subarray(0, -16)), decipher.final()]);
  let end = plain.length - 1;
  while (end > 0 && plain[end] === 0) end -= 1;
  return JSON.parse(plain.subarray(0, end).toString("utf8"));
}

/** The app's fake database with one group, the three people, and the devices that turned push on. */
function setup(t, { state = group(), devices = ["sam", "jordan"], tables = {}, rpc = {}, missing = [] } = {}) {
  const phones = {};
  for (const who of ["alexi", "sam", "jordan"]) phones[who] = device(`${who}-phone`);
  const fake = createFakeSupabase({
    tables: {
      workspaces: [{ slug: SLUG, state, updated_at: "2026-12-22T10:00:00.000Z" }],
      push_subscriptions: devices.map((who) => ({ endpoint: phones[who].subscription.endpoint, p256dh: phones[who].subscription.keys.p256dh, auth: phones[who].subscription.keys.auth, user_id: { sam: SAM, jordan: JORDAN, alexi: ALEXI }[who], weekly_nudge: false })),
      notification_log: [],
      ...tables,
    },
    rpc,
    missing,
  });
  const restore = installFakeSupabase(fake);
  const previous = { ...process.env };
  const keys = webpush.generateVAPIDKeys();
  Object.assign(process.env, { VAPID_PUBLIC_KEY: keys.publicKey, VAPID_PRIVATE_KEY: keys.privateKey, VAPID_SUBJECT: "mailto:test@example.com", CRON_SECRET: "cron-secret-for-tests" });
  t.after(() => {
    restore();
    for (const key of Object.keys(process.env)) if (!(key in previous)) delete process.env[key];
    Object.assign(process.env, previous);
  });
  const call = async (handler, { method = "POST", headers = {}, body, query = {} } = {}) => {
    const captured = { status: null, body: null };
    const response = {
      setHeader() {},
      status(code) { captured.status = code; return this; },
      json(value) { captured.body = value; return this; },
      end(value) { captured.body = value; return this; },
    };
    await handler({ method, headers, body, query }, response);
    return captured;
  };
  const as = (who) => ({ authorization: `Bearer ${who === "alexi" ? "fake-token" : `fake-token-${who}`}` });
  const pushesTo = (who) => (fake.db._push || []).filter((entry) => entry.endpoint === phones[who].subscription.endpoint);
  const row = () => fake.db.workspaces.find((entry) => entry.slug === SLUG);
  const plan = () => normalizeWorkspaceState(row().state).plans.find((entry) => entry.id === "plan_dinner");
  return { fake, call, as, pushesTo, row, plan, phones };
}

const timeChosen = (call, as = "alexi") => call(notifyHandler, { headers: { authorization: `Bearer ${as === "alexi" ? "fake-token" : `fake-token-${as}`}` }, body: { slug: SLUG, planId: "plan_dinner", kind: "time-chosen" } });

// -------------------------------------------------------- 1. one-tap RSVP

test("one-tap RSVP: the push offers Going and Can't make it; the link answers for its own person, once", async (t) => {
  const { fake, call, pushesTo, plan, phones } = setup(t);
  const sent = await timeChosen(call);
  assert.equal(sent.status, 200);
  assert.equal(sent.body.sent, 2, "Sam and Jordan, not Alexi");

  const samMessage = readPush(pushesTo("sam").at(-1).raw, phones.sam);
  assert.deepEqual(samMessage.actions.map((action) => action.title), ["Going", "Can't make it"]);
  const samToken = samMessage.rsvpToken;
  assert.match(samToken, RSVP_LINK_PATTERN);
  assert.equal(fake.db.push_rsvp_tokens.length, 2, "one stored hash per person who got a push");
  assert.ok(!JSON.stringify(fake.db.push_rsvp_tokens).includes(samToken), "the code itself is never stored");

  // Signed out, from the notification: no sign-in, and the answer is Sam's alone.
  const going = await call(notifyHandler, { body: { kind: "rsvp", token: samToken, answer: "yes", memberId: "m_jordan" } });
  assert.equal(going.status, 200);
  assert.deepEqual(going.body, { ok: true, answer: "yes", activity: "Dinner" });
  assert.equal(plan().rsvp.answers.m_sam, "yes");
  assert.equal(plan().rsvp.answers.m_jordan, undefined, "a body field can't name someone else");

  // Used once.
  const again = await call(notifyHandler, { body: { kind: "rsvp", token: samToken, answer: "no" } });
  assert.equal(again.status, 410);
  assert.equal(again.body.decision, "used");
  assert.equal(plan().rsvp.answers.m_sam, "yes", "the second tap changes nothing");

  // Bad input is refused without touching the group.
  assert.equal((await call(notifyHandler, { body: { kind: "rsvp", token: "short", answer: "yes" } })).status, 400);
  assert.equal((await call(notifyHandler, { body: { kind: "rsvp", token: samToken, answer: "maybe" } })).status, 400);
});

test("one-tap RSVP: someone signed in can't use another person's link; the link's own person can", async (t) => {
  const { call, as, pushesTo, plan, phones } = setup(t);
  await timeChosen(call);
  const jordanToken = readPush(pushesTo("jordan").at(-1).raw, phones.jordan).rsvpToken;

  const sams = await call(notifyHandler, { headers: as("sam"), body: { kind: "rsvp", token: jordanToken, answer: "yes" } });
  assert.equal(sams.status, 403);
  assert.equal(sams.body.decision, "other-person");
  assert.equal(plan().rsvp?.answers?.m_jordan, undefined, "Jordan's answer is untouched");

  const mine = await call(notifyHandler, { headers: as("jordan"), body: { kind: "rsvp", token: jordanToken, answer: "no" } });
  assert.equal(mine.status, 200);
  assert.equal(plan().rsvp.answers.m_jordan, "no");
  assert.equal(plan().rsvp.answers.m_sam, undefined, "Sam didn't answer");
});

test("one-tap RSVP: an expired link does nothing", async (t) => {
  const { fake, call, pushesTo, plan, phones } = setup(t);
  await timeChosen(call);
  const token = readPush(pushesTo("sam").at(-1).raw, phones.sam).rsvpToken;
  for (const row of fake.db.push_rsvp_tokens) row.expires_at = new Date(Date.now() - 1000).toISOString();

  const late = await call(notifyHandler, { body: { kind: "rsvp", token, answer: "yes" } });
  assert.equal(late.status, 410);
  assert.equal(late.body.decision, "expired");
  assert.equal(plan().rsvp, undefined, "nothing was saved");
  assert.ok(!fake.db.push_rsvp_tokens.find((row) => row.member_id === "m_sam").used_at, "an expired link isn't even used up");
});

test("one-tap RSVP: an unknown code is refused, and a plan that moved on takes no answer", async (t) => {
  const { fake, call, pushesTo, plan, phones } = setup(t);
  await timeChosen(call);
  const token = readPush(pushesTo("sam").at(-1).raw, phones.sam).rsvpToken;
  assert.equal((await call(notifyHandler, { body: { kind: "rsvp", token: "A".repeat(32), answer: "yes" } })).status, 400);

  // The time changes after the push: the old link must not answer for the new time.
  const moved = group({ chosen: new Date(Date.now() + 80 * HOUR).toISOString() });
  fake.db.workspaces[0].state = moved;
  const late = await call(notifyHandler, { body: { kind: "rsvp", token, answer: "yes" } });
  assert.equal(late.status, 409);
  assert.equal(plan().rsvp, undefined);
});

// --------------------------------------------------- 2. friend-request push

function friendRequest(extra = {}) {
  return {
    id: "fr-1",
    requester_id: ALEXI,
    recipient_id: null,
    recipient_email: "sam@example.com",
    recipient_phone: null,
    status: "pending",
    created_at: "2026-12-22T09:00:00.000Z",
    ...extra,
  };
}

test("friend request: the recipient gets one push if they turned push on; nobody else does", async (t) => {
  const rpc = { friend_request_push_target: ({ p_request_id }) => (p_request_id === "fr-1" ? SAM : null) };
  const { fake, call, as, pushesTo, phones } = setup(t, { state: group(), tables: { friend_requests: [friendRequest()] }, rpc });
  const sent = await call(notifyHandler, { headers: as("alexi"), body: { kind: "friend-request", email: "Sam@Example.com" } });
  assert.equal(sent.status, 200);
  assert.equal(sent.body.ok, true, "the answer never says whether a push went");
  assert.equal(pushesTo("sam").length, 1);
  assert.equal(readPush(pushesTo("sam").at(-1).raw, phones.sam).title, "New friend request on Waddle");
  assert.equal(pushesTo("alexi").length, 0, "not the requester");

  await call(notifyHandler, { headers: as("alexi"), body: { kind: "friend-request", email: "sam@example.com" } });
  assert.equal(pushesTo("sam").length, 1, "one push per request");
  assert.equal(fake.db.notification_log.filter((row) => row.key === "friend-request:fr-1").length, 1);
});

test("friend request: no push when the recipient has push off, when the caller didn't send it, or when nothing matches", async (t) => {
  const rpc = { friend_request_push_target: () => JORDAN };
  const { call, as, pushesTo } = setup(t, { devices: ["sam"], tables: { friend_requests: [friendRequest({ id: "fr-2", recipient_email: "jordan@example.com" })] }, rpc });
  await call(notifyHandler, { headers: as("alexi"), body: { kind: "friend-request", email: "jordan@example.com" } });
  assert.equal(pushesTo("jordan").length, 0, "Jordan never turned push on");

  // Sam can't make a push about a request Alexi sent.
  await call(notifyHandler, { headers: as("sam"), body: { kind: "friend-request", email: "jordan@example.com" } });
  assert.equal(pushesTo("sam").length, 0);
  assert.equal((await call(notifyHandler, { headers: as("alexi"), body: { kind: "friend-request" } })).status, 400, "who it was for is required");
  assert.equal((await call(notifyHandler, { body: { kind: "friend-request", email: "x@example.com" } })).status, 401, "signed in first");
});

// ---------------------------------------------------- 3. fail soft before the SQL runs

test("before the SQL runs: pushes still go out without buttons, the link answer says so, and the RSVP path still works", async (t) => {
  // The table and function don't exist yet: the server must not break.
  const { fake, call, as, pushesTo, plan, phones, row } = setup(t, {
    tables: { friend_requests: [friendRequest()] },
    missing: ["push_rsvp_tokens"],
  });
  const sent = await timeChosen(call);
  assert.equal(sent.status, 200);
  assert.equal(sent.body.sent, 2, "the time-chosen push still goes to both");
  const message = readPush(pushesTo("sam").at(-1).raw, phones.sam);
  assert.equal(message.actions, undefined, "no buttons without the table");
  assert.equal(message.rsvpToken, undefined);
  assert.equal(message.title, "Dinner: time chosen");

  // A one-tap answer says it isn't available yet; the app still works.
  const link = await call(notifyHandler, { body: { kind: "rsvp", token: "A".repeat(32), answer: "yes" } });
  assert.equal(link.status, 503);

  // The existing RSVP path, from the group page, still saves a member's own answer.
  const page = await call(workspaceHandler, { method: "GET", query: { slug: SLUG }, headers: as("sam") });
  assert.equal(page.status, 200);
  const saved = await call(workspaceHandler, {
    method: "PUT",
    query: { slug: SLUG },
    headers: as("sam"),
    body: { rev: row().updated_at, state: { ...page.body.state, plans: page.body.state.plans.map((entry) => (entry.id === "plan_dinner" ? { ...entry, rsvp: { at: plan().chosen, answers: { m_sam: "yes" } } } : entry)) } },
  });
  assert.equal(saved.status, 200);
  assert.equal(plan().rsvp.answers.m_sam, "yes", "the group view's RSVP still lands");

  // A friend request still saves, and its push just doesn't go (no rpc to find the account).
  const fr = await call(notifyHandler, { headers: as("alexi"), body: { kind: "friend-request", email: "sam@example.com" } });
  assert.equal(fr.status, 200);
  assert.equal(pushesTo("sam").filter((entry) => readPush(entry.raw, phones.sam).title === "New friend request on Waddle").length, 0);
  assert.equal(fake.db.push_rsvp_tokens, undefined);
});

test("before the friend-request function exists: the request is still answered and no push is made", async (t) => {
  const { call, as, pushesTo } = setup(t, { tables: { friend_requests: [friendRequest()] } });
  const result = await call(notifyHandler, { headers: as("alexi"), body: { kind: "friend-request", email: "sam@example.com" } });
  assert.equal(result.status, 200);
  assert.equal(pushesTo("sam").length, 0, "no function, no target, no push");
});

test("the nightly cleanup still runs when the link table isn't there yet", async (t) => {
  const { call } = setup(t, { missing: ["push_rsvp_tokens"] });
  const result = await call(cronHandler, { headers: { authorization: "Bearer cron-secret-for-tests" }, query: { job: "retention" } });
  assert.equal(result.status, 200);
});
