import test from "node:test";
import assert from "node:assert/strict";
import { toCents, normalizeBill, equalBill, shares, balances, settle, summarizeBill, billTotals } from "../lib/split.js";

const ids = ["a", "b", "c"];
const sum = (obj) => Object.values(obj).reduce((x, y) => x + y, 0);

test("toCents reads money as whole cents and refuses nonsense", () => {
  assert.equal(toCents("12.5"), 1250);
  assert.equal(toCents("12,50"), 1250);
  assert.equal(toCents(3.2), 320);
  assert.equal(toCents("3.333"), null);
  assert.equal(toCents("-1"), null);
  assert.equal(toCents("abc"), null);
  assert.equal(toCents(""), null);
});

test("an even split gives the extra cent to the first people by id, and adds up", () => {
  const bill = equalBill({ totalCents: 1000, paidBy: "a", members: ids });
  assert.deepEqual(shares(bill, ids), { a: 334, b: 333, c: 333 });
  assert.equal(sum(shares(bill, ids)), 1000);
});

test("items are shared only by the people named on them", () => {
  const bill = normalizeBill({
    paidBy: "b",
    items: [
      { id: "1", name: "Pasta", cents: 1200, sharedBy: ["a", "b"] },
      { id: "2", name: "Wine", cents: 600, sharedBy: ["b"] },
    ],
  }, new Set(ids));
  assert.deepEqual(shares(bill, ids), { a: 600, b: 1200, c: 0 });
});

test("tip and tax follow each person's items, exactly", () => {
  const bill = normalizeBill({
    paidBy: "a",
    tipCents: 180,
    taxCents: 0,
    items: [
      { id: "1", name: "x", cents: 600, sharedBy: ["a"] },
      { id: "2", name: "y", cents: 1200, sharedBy: ["b"] },
    ],
  }, new Set(ids));
  assert.deepEqual(shares(bill, ids), { a: 600 + 60, b: 1200 + 120, c: 0 });
  assert.equal(sum(shares(bill, ids)), billTotals(bill).total);
});

test("the payer is owed the rest, and the transfers square everyone up", () => {
  const bill = normalizeBill({
    paidBy: "a",
    items: [
      { id: "1", name: "x", cents: 600, sharedBy: ["a"] },
      { id: "2", name: "y", cents: 1200, sharedBy: ["b"] },
    ],
  }, new Set(ids));
  const net = balances(bill, ids);
  assert.deepEqual(net, { a: 600 - 1800, b: 1200, c: 0 });
  assert.equal(sum(net), 0);
  assert.deepEqual(settle(net), [{ from: "b", to: "a", cents: 1200 }]);
});

test("three people settle in a few transfers, and every balance clears", () => {
  const net = { a: -500, b: 300, c: 200 };
  const transfers = settle(net);
  const after = { ...net };
  for (const t of transfers) {
    after[t.from] -= t.cents;
    after[t.to] += t.cents;
  }
  assert.deepEqual(after, { a: 0, b: 0, c: 0 });
  assert.equal(transfers.length, 2);
});

test("bad input is cleaned or refused, never trusted", () => {
  const members = new Set(ids);
  assert.equal(normalizeBill({ paidBy: "zz", items: [{ cents: 100, sharedBy: ["a"] }] }, members), null, "payer must be a member");
  assert.equal(normalizeBill({ paidBy: "a", items: [{ cents: -5, sharedBy: ["a"] }] }, members), null, "negative cents refused");
  assert.equal(normalizeBill({ paidBy: "a", items: [{ cents: 100, sharedBy: ["stranger"] }] }, members), null, "no known person on the item");
  const kept = normalizeBill({ paidBy: "a", items: [{ cents: 100, sharedBy: ["a", "stranger"] }] }, members);
  assert.deepEqual(kept.items[0].sharedBy, ["a"], "strangers dropped from an item");
  assert.equal(normalizeBill({ paidBy: "a", currency: "cad", items: [{ cents: 1, sharedBy: ["a"] }] }, members).currency, "CAD");
});

test("random bills always add up and always settle to zero", () => {
  let seed = 7;
  const rand = (n) => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed % n;
  };
  const people = ["p1", "p2", "p3", "p4", "p5"];
  for (let run = 0; run < 300; run += 1) {
    const items = Array.from({ length: 1 + rand(6) }, (_, i) => {
      const picked = people.filter(() => rand(2) === 0);
      return { id: `i${i}`, name: "x", cents: rand(100000), sharedBy: picked.length ? picked : ["p1"] };
    });
    const bill = normalizeBill({ paidBy: people[rand(5)], items, tipCents: rand(5000), taxCents: rand(3000) }, new Set(people));
    const summary = summarizeBill(bill, people);
    assert.equal(sum(summary.shares), summary.total, `shares add up (run ${run})`);
    const net = balances(bill, people);
    assert.equal(sum(net), 0);
    const after = { ...net };
    for (const t of summary.transfers) {
      after[t.from] -= t.cents;
      after[t.to] += t.cents;
    }
    assert.ok(Object.values(after).every((v) => v === 0), `transfers clear every balance (run ${run})`);
  }
});

import { mergeMemberBill, billScreenModel } from "../lib/split.js";

test("a member's save keeps everyone else's paid-up flags and changes only their own", () => {
  const stored = { paidBy: "a", items: [{ id: "1", name: "x", cents: 100, sharedBy: ["a", "b"] }], paidUp: ["a", "b"] };
  const incoming = { paidBy: "a", items: [{ id: "1", name: "x", cents: 100, sharedBy: ["a", "b"] }], paidUp: ["c"] };
  const merged = mergeMemberBill(stored, incoming, "b");
  assert.deepEqual(merged.paidUp, ["a"], "a's stored flag stays; c's flag from the save is ignored; b's own flag follows the save (not sent, so unmarked)");
  const marked = mergeMemberBill(stored, { ...incoming, paidUp: ["b", "c"] }, "b");
  assert.deepEqual([...marked.paidUp].sort(), ["a", "b"], "b marks their own flag; a stays; c ignored");
  const unmarked = mergeMemberBill(stored, { ...incoming, paidUp: [] }, "b");
  assert.deepEqual(unmarked.paidUp, ["a"], "b unmarks their own flag, a stays");
  assert.equal(mergeMemberBill(stored, null, "b"), null, "no bill in, no bill out");
  const payerTicks = mergeMemberBill(stored, { ...incoming, paidUp: ["b", "c"] }, "a");
  assert.deepEqual([...payerTicks.paidUp].sort(), ["b", "c"], "the payer can set anyone's flag");
});

test("the bill screen model lists the group, hides guests, and knows whether I've paid", () => {
  const members = [{ id: "a", name: "Ann" }, { id: "b", name: "Ben" }, { id: "g", name: "Guest", pending: true }];
  const plan = { bill: { paidBy: "a", items: [{ id: "1", name: "x", cents: 1000, sharedBy: ["a", "b"] }], paidUp: ["b"] } };
  const model = billScreenModel(plan, members, "b");
  assert.deepEqual(model.people.map((p) => p.id), ["a", "b"]);
  assert.equal(model.me, "b");
  assert.equal(model.paidMe, true);
  assert.equal(billScreenModel({}, members, "a").bill, null);
});
