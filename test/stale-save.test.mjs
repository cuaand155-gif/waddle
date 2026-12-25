// A device with an old copy of your upkeep or sharing choices must not send back what it only read.
import test from "node:test";
import assert from "node:assert/strict";
import { createSharingSettingsStore, defaultSharing, normalizeSharing, pushSharing, togglePicked } from "../lib/sharing.js";
import { createUpkeepStore, normalizeUpkeep, pushUpkeep, updatePerson } from "../lib/upkeep.js";

// The table calls the two stores make (select...eq...maybeSingle, upsert with onConflict), in memory.
// `writes` counts the upserts, so a test can see whether a device sent anything.
function fakeClient(tables = {}) {
  const writes = [];
  return {
    writes,
    from(table) {
      const rows = (tables[table] ||= []);
      return {
        select() {
          let found = null;
          const query = {
            eq(column, value) { found = rows.find((row) => row[column] === value) ?? null; return query; },
            async maybeSingle() { return { data: found, error: null }; },
          };
          return query;
        },
        async upsert(row, { onConflict }) {
          writes.push(table);
          const at = rows.findIndex((r) => r[onConflict] === row[onConflict]);
          if (at >= 0) rows[at] = { ...rows[at], ...row };
          else rows.push({ ...row });
          return { error: null };
        },
      };
    },
  };
}

test("upkeep: an old copy's edit for one friend keeps a newer note for another friend from another device", async () => {
  const client = fakeClient();
  const store = createUpkeepStore(client);
  const me = "user-1";
  // Device A saves Sam's note, then device B loads it and saves a newer note for Sam.
  let a = updatePerson(normalizeUpkeep({}), "sam", { note: "first" }, new Date("2026-12-20T10:00:00Z"));
  await pushUpkeep(store, me, a);
  let b = normalizeUpkeep((await store.load(me)).data.upkeep);
  b = updatePerson(b, "sam", { note: "from B" }, new Date("2026-12-21T10:00:00Z"));
  await pushUpkeep(store, me, b);
  // Device A, still holding its old copy, makes a real edit for Jo.
  a = updatePerson(a, "jo", { note: "from A" }, new Date("2026-12-22T10:00:00Z"));
  const result = await pushUpkeep(store, me, a);
  assert.equal(result.error, null);
  const remote = normalizeUpkeep((await store.load(me)).data.upkeep);
  assert.equal(remote.people.sam.note, "from B", "B's newer note survives");
  assert.equal(remote.people.jo.note, "from A", "A's real edit goes out");
  assert.equal(result.upkeep.people.sam.note, "from B", "A keeps B's note on this device too");
});

test("upkeep: a device with an old copy and no edits writes nothing", async () => {
  const client = fakeClient();
  const store = createUpkeepStore(client);
  const me = "user-1";
  const first = updatePerson(normalizeUpkeep({}), "sam", { note: "first" }, new Date("2026-12-20T10:00:00Z"));
  await pushUpkeep(store, me, first);
  const b = updatePerson(normalizeUpkeep((await store.load(me)).data.upkeep), "sam", { note: "from B" }, new Date("2026-12-21T10:00:00Z"));
  await pushUpkeep(store, me, b);
  const writesBefore = client.writes.length;
  const quiet = await pushUpkeep(store, me, first); // A's old copy, unchanged
  assert.equal(client.writes.length, writesBefore, "nothing is sent");
  assert.equal(quiet.upkeep.people.sam.note, "from B", "A takes the account's newer note");
});

// A device's copy of the choices: what it has now, and the account's copy it last had in step.
async function signIn(store, me) {
  const copy = normalizeSharing((await store.load(me)).data.settings);
  return { sharing: copy, base: copy };
}
async function save(store, me, device, next) {
  const result = await pushSharing(store, me, next, device.base);
  device.base = result.base;
  device.sharing = result.sharing;
  return result;
}

test("sharing: a setting changed here goes out, and a pick made on another device stays", async () => {
  const client = fakeClient();
  const store = createSharingSettingsStore(client);
  const me = "user-1";
  await save(store, me, { base: null }, { ...defaultSharing(), updatedAt: "2026-12-20T10:00:00.000Z" });
  const a = await signIn(store, me);
  const b = await signIn(store, me);
  await save(store, me, b, togglePicked({ ...b.sharing, updatedAt: "2026-12-21T10:00:00.000Z" }, "Dinner at Luma"));
  await save(store, me, a, { ...a.sharing, friends: "all", updatedAt: "2026-12-22T10:00:00.000Z" });
  const remote = (await store.load(me)).data.settings;
  assert.equal(remote.friends, "all", "A's change goes out");
  assert.equal(remote.picked.length, 1, "B's pick survives A's change");
  assert.equal(a.sharing.picked.length, 1, "A keeps B's pick on this device too");
});

test("sharing: a device with no edits writes nothing and takes the account's copy", async () => {
  const client = fakeClient();
  const store = createSharingSettingsStore(client);
  const me = "user-1";
  await save(store, me, { base: null }, { ...defaultSharing(), updatedAt: "2026-12-20T10:00:00.000Z" });
  const a = await signIn(store, me);
  const b = await signIn(store, me);
  await save(store, me, b, togglePicked({ ...b.sharing, updatedAt: "2026-12-21T10:00:00.000Z" }, "Dinner at Luma"));
  const writesBefore = client.writes.length;
  await save(store, me, a, a.sharing); // A syncs with no edits
  assert.equal(client.writes.length, writesBefore, "nothing is sent");
  assert.equal(a.sharing.picked.length, 1, "A takes B's pick");
});
