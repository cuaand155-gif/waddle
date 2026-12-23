// Bill splitting: who owes whom for one bill, with no money moved.
//
// A bill is stored as plain data (the same shape in Waddle and Tablemate, see
// test/split.test.mjs in each repo):
//
//   bill = {
//     currency: "CAD",
//     paidBy:   memberId,                       // the person who paid the whole bill
//     items:    [{ id, name, cents, sharedBy: [memberId, …] }],
//     tipCents: 0, taxCents: 0,                 // split in proportion to each person's items
//     paidUp:   [memberId, …]                   // people who said they settled up (by hand)
//   }
//
// Everything works in whole cents. Remainders go to people in sorted id order, so
// the same bill always gives the same answer. Nothing here moves money: the output is
// "who owes whom how much", and the people in the group settle it however they like.

export const BILL_LIMITS = { items: 40, name: 60, cents: 100_000_000, currency: "CAD" };

// When someone deletes their Tablemate data, their id in a shared bill becomes "former-" plus 8 hex
// characters. Waddle doesn't know those people, but their share and any payment still count.
const FORMER_PLACEHOLDER = /^former-[0-9a-f]{8}$/;

const text = (value, max) => (typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "");
const isCents = (value) => Number.isSafeInteger(value) && value >= 0 && value <= BILL_LIMITS.cents;

/** "12.5", "12.50", 12.5 or "12,50" to whole cents; null when it isn't a sensible amount. */
export function toCents(value) {
  if (typeof value === "number") return Number.isFinite(value) && value >= 0 ? Math.round(value * 100) : null;
  if (typeof value !== "string") return null;
  const match = value.trim().replace(",", ".").match(/^(\d{1,8})(?:\.(\d{1,2}))?$/);
  if (!match) return null;
  const cents = Number(match[1]) * 100 + Number((match[2] || "0").padEnd(2, "0"));
  return isCents(cents) ? cents : null;
}

/** Even split of whole cents; the first people (sorted by id) take the extra cent. */
function splitEvenly(amount, ids) {
  const sorted = [...ids].sort();
  const out = Object.fromEntries(sorted.map((id) => [id, 0]));
  if (!sorted.length) return out;
  const base = Math.floor(amount / sorted.length);
  const extra = amount - base * sorted.length;
  sorted.forEach((id, index) => (out[id] = base + (index < extra ? 1 : 0)));
  return out;
}

/** Splits amount in proportion to weights (cents per person). Largest remainder, exact in BigInt. */
function splitProportional(amount, weights, ids) {
  const sorted = [...ids].sort();
  const total = sorted.reduce((sum, id) => sum + (weights[id] || 0), 0);
  if (!amount) return Object.fromEntries(sorted.map((id) => [id, 0]));
  if (!total) return splitEvenly(amount, sorted);
  const a = BigInt(amount);
  const t = BigInt(total);
  const parts = sorted.map((id) => {
    const product = a * BigInt(weights[id] || 0);
    return { id, base: product / t, rest: product % t };
  });
  let leftover = amount - parts.reduce((sum, part) => sum + Number(part.base), 0);
  const byRest = [...parts].sort((x, y) => (x.rest === y.rest ? (x.id < y.id ? -1 : 1) : x.rest > y.rest ? -1 : 1));
  for (let i = 0; leftover > 0; i += 1, leftover -= 1) byRest[i % byRest.length].base += 1n;
  return Object.fromEntries(parts.map((part) => [part.id, Number(part.base)]));
}

/**
 * Cleans a stored bill: current members (and people who have since left, `formerIds`, so their
 * share stays on the bill), no empty or zero items, capped. Returns null when the bill can't be
 * used (no payer among the known people, no usable item, nothing to pay).
 */
export function normalizeBill(raw, memberIds, formerIds = null) {
  if (!raw || typeof raw !== "object") return null;
  const former = new Set(formerIds || []);
  const known = (id) => typeof id === "string" && id && (!memberIds || memberIds.has(id) || former.has(id) || FORMER_PLACEHOLDER.test(id));
  if (!known(raw.paidBy)) return null;
  const items = [];
  for (const [index, item] of (Array.isArray(raw.items) ? raw.items : []).entries()) {
    const sharedBy = [...new Set((Array.isArray(item?.sharedBy) ? item.sharedBy : []).filter(known))];
    // Negative, non-numeric and zero amounts are not items: a bill needs something to pay.
    const cents = isCents(item?.cents) && item.cents > 0 ? item.cents : null;
    if (cents === null || !sharedBy.length) continue;
    items.push({
      id: text(item.id, 40) || `item_${index + 1}`,
      name: text(item.name, BILL_LIMITS.name) || "Item",
      cents,
      sharedBy,
    });
    if (items.length >= BILL_LIMITS.items) break;
  }
  if (!items.length) return null;
  const tipCents = isCents(raw.tipCents) ? raw.tipCents : 0;
  const taxCents = isCents(raw.taxCents) ? raw.taxCents : 0;
  const currency = /^[A-Z]{3}$/.test(raw.currency) ? raw.currency : BILL_LIMITS.currency;
  const paidUp = [...new Set((Array.isArray(raw.paidUp) ? raw.paidUp : []).filter(known))];
  return { currency, paidBy: raw.paidBy, items, tipCents, taxCents, paidUp };
}

/** One shared amount, for "the group bill" with no items. Zero, negative or empty splits give null. */
export function equalBill({ totalCents, paidBy, members, currency = BILL_LIMITS.currency, name = "Bill" }) {
  return normalizeBill(
    { currency, paidBy, items: [{ id: "item_1", name, cents: totalCents, sharedBy: members }] },
    new Set(members),
  );
}

/**
 * Everyone the bill names (payer and each item's sharers) plus the given members. A person who has
 * left the group still has a share, so the maths must count them; otherwise their share vanishes.
 */
export function participantsOf(bill, memberIds = []) {
  const ids = new Set(memberIds);
  if (bill.paidBy) ids.add(bill.paidBy);
  for (const item of bill.items) for (const id of item.sharedBy) ids.add(id);
  return [...ids].sort();
}

export function billTotals(bill) {
  const subtotal = bill.items.reduce((sum, item) => sum + item.cents, 0);
  return { subtotal, tip: bill.tipCents, tax: bill.taxCents, total: subtotal + bill.tipCents + bill.taxCents };
}

/** Each person's share in cents. The shares always add up to the bill's total. */
export function shares(bill, memberIds) {
  const ids = participantsOf(bill, memberIds);
  const owed = Object.fromEntries(ids.map((id) => [id, 0]));
  const subtotals = Object.fromEntries(ids.map((id) => [id, 0]));
  for (const item of bill.items) {
    const part = splitEvenly(item.cents, item.sharedBy);
    for (const [id, cents] of Object.entries(part)) subtotals[id] = (subtotals[id] || 0) + cents;
  }
  const extras = splitProportional(bill.tipCents + bill.taxCents, subtotals, ids);
  for (const id of ids) owed[id] = (subtotals[id] || 0) + (extras[id] || 0);
  return owed;
}

/** Net position per person: positive = owes money, negative = is owed money. Sums to zero. */
export function balances(bill, memberIds) {
  const owed = shares(bill, memberIds);
  const { total } = billTotals(bill);
  const net = {};
  for (const id of Object.keys(owed)) net[id] = (owed[id] || 0) - (id === bill.paidBy ? total : 0);
  return net;
}

/**
 * Who pays whom to square up. Largest debts first, so a handful of transfers covers
 * everyone. Not always the absolute minimum count, but always exact.
 */
export function settle(net) {
  const debtors = Object.entries(net).filter(([, cents]) => cents > 0).map(([id, cents]) => ({ id, cents }));
  const creditors = Object.entries(net).filter(([, cents]) => cents < 0).map(([id, cents]) => ({ id, cents: -cents }));
  const byAmount = (x, y) => y.cents - x.cents || (x.id < y.id ? -1 : 1);
  debtors.sort(byAmount);
  creditors.sort(byAmount);
  const transfers = [];
  while (debtors.length && creditors.length) {
    const debtor = debtors[0];
    const creditor = creditors[0];
    const cents = Math.min(debtor.cents, creditor.cents);
    transfers.push({ from: debtor.id, to: creditor.id, cents });
    debtor.cents -= cents;
    creditor.cents -= cents;
    if (!debtor.cents) debtors.shift();
    if (!creditor.cents) creditors.shift();
    debtors.sort(byAmount);
    creditors.sort(byAmount);
  }
  return transfers;
}

/** Everything a screen needs: totals, each share, who owes whom, and who has said they're square. */
export function summarizeBill(bill, memberIds) {
  const ids = participantsOf(bill, memberIds);
  const net = balances(bill, ids);
  return {
    ...billTotals(bill),
    currency: bill.currency,
    paidBy: bill.paidBy,
    shares: shares(bill, ids),
    transfers: settle(net),
    paidUp: bill.paidUp.filter((id) => ids.includes(id)),
  };
}

/**
 * A save from a member: the bill's amounts come from the save (any member may fix them), but
 * "paid up" flags are kept per person. A member's save can change only their own flag, and
 * everyone else's stored flags stay as they were. The person who paid can set anyone's flag.
 * Null in, null out.
 */
export function mergeMemberBill(stored, incoming, callerId) {
  if (!incoming) return null;
  // The person who paid the bill can mark anyone paid up; everyone else only themselves.
  if (callerId && stored && callerId === stored.paidBy) return { ...incoming, paidUp: [...new Set(incoming.paidUp || [])] };
  const storedPaid = Array.isArray(stored?.paidUp) ? stored.paidUp : [];
  const others = storedPaid.filter((id) => id !== callerId);
  const mine = callerId && Array.isArray(incoming.paidUp) && incoming.paidUp.includes(callerId) ? [callerId] : [];
  return { ...incoming, paidUp: [...new Set([...others, ...mine])] };
}

/**
 * What the bill screen needs for one plan: the group's members (names and ids), the saved bill
 * (or null) and whether this person can edit it. Guests never get here (they don't see the bill).
 */
export function billScreenModel(plan, members, callerId, formerIds = null) {
  const people = (members || []).filter((member) => !member.pending).map((member) => ({ id: member.id, name: member.name || "Member" }));
  const ids = people.map((person) => person.id);
  const bill = normalizeBill(plan?.bill, new Set(ids), formerIds);
  // Someone who left still has a share on the bill: list them so the money still adds up on screen.
  if (bill) {
    for (const id of participantsOf(bill, [])) {
      if (!ids.includes(id)) people.push({ id, name: "Former member", left: true });
    }
  }
  return {
    people,
    bill,
    me: callerId && ids.includes(callerId) ? callerId : null,
    paidMe: Boolean(bill && callerId && bill.paidUp.includes(callerId)),
  };
}
