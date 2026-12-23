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

import { participantsOf } from "../lib/split.js";
import { normalizeWorkspaceState } from "../lib/planner.js";

test("uneven shares: each person pays only for the items they share, to the cent", () => {
  const bill = normalizeBill({
    paidBy: "a",
    items: [
      { id: "1", name: "Pizza", cents: 1000, sharedBy: ["a", "b", "c"] },
      { id: "2", name: "Salad", cents: 500, sharedBy: ["b"] },
    ],
  }, new Set(ids));
  const owed = shares(bill, ids);
  assert.deepEqual(owed, { a: 334, b: 333 + 500, c: 333 });
  assert.equal(sum(owed), 1500);
});

test("rounding: a leftover cent of tip goes to the first person by id on a tie, and the shares add up exactly", () => {
  const bill = normalizeBill({ paidBy: "c", tipCents: 1, taxCents: 0, items: [{ id: "1", name: "x", cents: 1000, sharedBy: ["a", "b"] }] }, new Set(ids));
  const owed = shares(bill, ids);
  assert.deepEqual(owed, { a: 501, b: 500, c: 0 }, "the odd cent goes to a");
  assert.equal(sum(owed), 1001);
});

test("tax and tip split in proportion to items; a person with no items pays no tip", () => {
  const bill = normalizeBill({
    paidBy: "a",
    tipCents: 100,
    taxCents: 33,
    items: [
      { id: "1", name: "x", cents: 700, sharedBy: ["a"] },
      { id: "2", name: "y", cents: 300, sharedBy: ["b"] },
    ],
  }, new Set(ids));
  const owed = shares(bill, ids);
  assert.equal(owed.c, 0);
  assert.equal(owed.a, 700 + 70 + 23, "70% of tip and tax (23.1 rounds to 23)");
  assert.equal(owed.b, 300 + 30 + 10, "30% of tip and tax");
  assert.equal(sum(owed), billTotals(bill).total);
});

test("a payer who is not in the split is paid back the whole bill, and nets to zero", () => {
  const bill = normalizeBill({ paidBy: "c", items: [{ id: "1", name: "x", cents: 900, sharedBy: ["a", "b"] }] }, new Set(ids));
  assert.deepEqual(shares(bill, ids), { a: 450, b: 450, c: 0 });
  const net = balances(bill, ids);
  assert.deepEqual(net, { a: 450, b: 450, c: -900 });
  assert.equal(sum(net), 0);
  assert.deepEqual(settle(net), [{ from: "a", to: "c", cents: 450 }, { from: "b", to: "c", cents: 450 }]);
});

test("a member who leaves keeps their share: the bill still adds up and still settles", () => {
  const bill = normalizeBill({
    paidBy: "a",
    items: [{ id: "1", name: "x", cents: 900, sharedBy: ["a", "b", "c"] }],
  }, new Set(ids));
  // b has left the group; the bill names b, so b's 300 is still owed, not dropped.
  const remaining = ["a", "c"];
  const owed = shares(bill, remaining);
  assert.equal(owed.b, 300, "departed b keeps their share");
  assert.equal(sum(owed), 900, "shares still add up to the total");
  const net = balances(bill, remaining);
  assert.equal(sum(net), 0);
  assert.deepEqual(settle(net), [{ from: "b", to: "a", cents: 300 }, { from: "c", to: "a", cents: 300 }]);
});

test("a departed payer keeps the bill, and it still balances", () => {
  const bill = normalizeBill({ paidBy: "b", items: [{ id: "1", name: "x", cents: 600, sharedBy: ["a", "b"] }] }, new Set(ids), ["b"]);
  assert.ok(bill, "bill not dropped when the payer has left");
  assert.equal(bill.paidBy, "b");
  const net = balances(bill, ["a", "c"]);
  assert.deepEqual(net, { a: 300, b: -300, c: 0 }, "the departed payer is owed the other half");
  assert.equal(sum(net), 0);
  assert.deepEqual(settle(net), [{ from: "a", to: "b", cents: 300 }]);
});

test("a stranger (never a member, never a former member) is still refused", () => {
  assert.equal(normalizeBill({ paidBy: "x", items: [{ cents: 100, sharedBy: ["a"] }] }, new Set(ids), ["b"]), null);
  const kept = normalizeBill({ paidBy: "a", items: [{ cents: 100, sharedBy: ["a", "x"] }] }, new Set(ids), ["b"]);
  assert.deepEqual(kept.items[0].sharedBy, ["a"]);
});

test("the planner keeps a departed member's bill share when the group is normalized", () => {
  const state = normalizeWorkspaceState({
    members: [{ id: "a", name: "Ann" }, { id: "c", name: "Cy" }],
    formerMemberIds: ["b"],
    plans: [{
      id: "p1",
      activity: "Dinner",
      bill: { paidBy: "a", items: [{ id: "1", name: "x", cents: 900, sharedBy: ["a", "b", "c"] }], paidUp: [] },
    }],
  });
  const bill = state.plans[0].bill;
  assert.ok(bill, "bill survives normalization");
  assert.deepEqual(bill.items[0].sharedBy, ["a", "b", "c"], "b stays on the item");
  assert.deepEqual(state.formerMemberIds, ["b"]);
});

test("the planner still drops an unknown person from a bill", () => {
  const state = normalizeWorkspaceState({
    members: [{ id: "a", name: "Ann" }],
    plans: [{ id: "p1", activity: "Dinner", bill: { paidBy: "a", items: [{ id: "1", name: "x", cents: 900, sharedBy: ["a", "zed"] }] } }],
  });
  assert.deepEqual(state.plans[0].bill.items[0].sharedBy, ["a"]);
});

test("a departed person still appears on the bill screen, labelled, so their share is visible", () => {
  const plan = { bill: { paidBy: "a", items: [{ id: "1", name: "x", cents: 900, sharedBy: ["a", "b"] }], paidUp: [] } };
  const model = billScreenModel(plan, [{ id: "a", name: "Ann" }], "a", ["b"]);
  assert.deepEqual(model.people.map((p) => p.id), ["a", "b"]);
  assert.equal(model.people[1].left, true);
  assert.deepEqual(participantsOf(model.bill), ["a", "b"]);
});

test("zero or negative totals are refused, and an empty split is refused", () => {
  const members = ["a", "b"];
  assert.equal(equalBill({ totalCents: 0, paidBy: "a", members }), null, "zero total");
  assert.equal(equalBill({ totalCents: -500, paidBy: "a", members }), null, "negative total");
  assert.equal(equalBill({ totalCents: 500, paidBy: "a", members: [] }), null, "nobody splitting");
  assert.equal(equalBill({ totalCents: 500, paidBy: "zz", members }), null, "payer not known");
  assert.equal(normalizeBill({ paidBy: "a", items: [{ id: "1", name: "x", cents: 0, sharedBy: ["a"] }] }, new Set(members)), null, "zero item");
  assert.ok(equalBill({ totalCents: 1, paidBy: "a", members }), "one cent is fine");
});

test("a bill that names a deleted Tablemate member keeps their share and the total", () => {
  const gone = "former-1a2b3c4d";
  const bill = normalizeBill({
    paidBy: "m_alexi",
    items: [{ id: "i1", name: "Pizza", cents: 3000, sharedBy: ["m_alexi", "m_sam", gone] }, { id: "i2", name: "Wine", cents: 1200, sharedBy: [gone] }],
    paidUp: [gone],
  }, new Set(["m_alexi", "m_sam"]));
  assert.deepEqual(bill.items.map((item) => item.sharedBy), [["m_alexi", "m_sam", gone], [gone]]);
  assert.deepEqual(bill.paidUp, [gone]);
  assert.equal(billTotals(bill).total, 4200);
  const owed = shares(bill, ["m_alexi", "m_sam"]);
  assert.equal(Object.values(owed).reduce((sum, cents) => sum + cents, 0), 4200);
  assert.equal(owed[gone], 2200);
});

test("a deleted member who paid keeps the bill, labelled as a former member on the screen", () => {
  const gone = "former-9f8e7d6c";
  const model = billScreenModel({ bill: { paidBy: gone, items: [{ id: "i1", name: "Dinner", cents: 5000, sharedBy: ["m_alexi", gone] }], paidUp: [] } }, [{ id: "m_alexi", name: "Alexi" }], "m_alexi", []);
  assert.ok(model.bill, "the bill is not dropped");
  assert.equal(model.bill.paidBy, gone);
  assert.deepEqual(model.people.find((person) => person.id === gone), { id: gone, name: "Former member", left: true });
});

test("an id that only looks like a former member is still refused", () => {
  const bill = normalizeBill({ paidBy: "m_alexi", items: [{ id: "i1", name: "Tea", cents: 500, sharedBy: ["former-12345", "former-ABCDEF12", "m_alexi"] }] }, new Set(["m_alexi"]));
  assert.deepEqual(bill.items[0].sharedBy, ["m_alexi"]);
});
