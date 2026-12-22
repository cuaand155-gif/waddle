// The bill for a plan: the total, tip, tax, who paid, who splits it, who has paid up,
// and who owes whom. Anyone in the group can save the amounts; each person marks only
// their own share paid. Nothing here moves money. Logic: lib/split.js (app.js saves it).
import { useState } from "react";
import { actions, useWaddle } from "@/lib/store";
import { balances, billTotals, settle, shares, toCents, type Bill } from "/lib/split.js";

const money = (cents: number) => new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD" }).format(cents / 100);

export function BillSplit() {
  const model = useWaddle()?.bill;
  if (!model) return null;
  return <BillPanel key={JSON.stringify(model.bill)} model={model} />;
}

type Model = NonNullable<NonNullable<ReturnType<typeof useWaddle>>["bill"]>;

function BillPanel({ model }: { model: Model }) {
  const { people, bill, me, paidMe } = model;
  const saved = bill as Bill | null;
  const [total, setTotal] = useState(saved ? (saved.items.reduce((s, i) => s + i.cents, 0) / 100).toFixed(2) : "");
  const [tip, setTip] = useState(saved?.tipCents ? (saved.tipCents / 100).toFixed(2) : "");
  const [tax, setTax] = useState(saved?.taxCents ? (saved.taxCents / 100).toFixed(2) : "");
  const [paidBy, setPaidBy] = useState(saved?.paidBy ?? me ?? people[0]?.id ?? "");
  const [splitWith, setSplitWith] = useState<string[]>(saved?.items[0]?.sharedBy ?? people.map((p) => p.id));
  const [message, setMessage] = useState("");
  const name = (id: string) => people.find((p) => p.id === id)?.name ?? "Someone";

  let summary: { total: number; shares: Record<string, number>; transfers: { from: string; to: string; cents: number }[] } | null = null;
  if (saved) {
    const ids = people.map((p) => p.id);
    summary = { ...billTotals(saved), shares: shares(saved, ids), transfers: settle(balances(saved, ids)) };
  }

  async function save(paidUp: string[]) {
    const totalCents = toCents(total);
    const tipCents = tip.trim() ? toCents(tip) : 0;
    const taxCents = tax.trim() ? toCents(tax) : 0;
    if (!totalCents || tipCents === null || taxCents === null) return setMessage("Enter the total as a number, like 45.00.");
    const ok = await actions.saveBill({ totalCents, tipCents, taxCents, paidBy, splitWith, paidUp });
    setMessage(ok === false ? "" : "Saved.");
  }

  return (
    <section className="bill-split card-panel" aria-label="Bill">
      <h3>Bill</h3>
      {summary && saved && (
        <>
          <p>Total <strong>{money(summary.total)}</strong>{summary.total !== (saved.items.reduce((s, i) => s + i.cents, 0)) ? " (with tip and tax)" : ""}, paid by {name(saved.paidBy)}.</p>
          <ul aria-label="Shares" className="pick-list">
            {people.map((p) => {
              const share = summary!.shares[p.id] ?? 0;
              if (!share && !saved.items.some((i) => i.sharedBy.includes(p.id))) return null;
              const paid = saved.paidUp.includes(p.id);
              return (
                <li key={p.id} className="pick-row">
                  <span>{p.id === me ? "You" : p.name} owe{p.id === me ? "" : "s"} {money(share)}</span>
                  {p.id === me ? (
                    <button type="button" className="outline-button" onClick={() => actions.markMyShare(!paidMe)}>{paidMe ? "Mark not paid" : "I've paid my share"}</button>
                  ) : (
                    <span>{paid ? "Paid up" : "Not yet"}</span>
                  )}
                </li>
              );
            })}
          </ul>
          <ul aria-label="Who pays whom" className="bill-transfers">
            {summary.transfers.length === 0 ? <li>Everyone is square.</li> : summary.transfers.map((t) => <li key={`${t.from}-${t.to}`}>{name(t.from)} pays {name(t.to)} {money(t.cents)}</li>)}
          </ul>
        </>
      )}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void save(saved?.paidUp ?? []);
        }}
        className="bill-form"
      >
        <label className="bill-field">Total <input className="text-input" inputMode="decimal" placeholder="45.00" value={total} onChange={(e) => setTotal(e.target.value)} /></label>
        <label className="bill-field">Tip <input className="text-input" inputMode="decimal" placeholder="0.00" value={tip} onChange={(e) => setTip(e.target.value)} /></label>
        <label className="bill-field">Tax <input className="text-input" inputMode="decimal" placeholder="0.00" value={tax} onChange={(e) => setTax(e.target.value)} /></label>
        <label className="bill-field">Who paid
          <select className="text-input" value={paidBy} onChange={(e) => setPaidBy(e.target.value)}>
            {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        <fieldset className="bill-split-with">
          <legend>Split with</legend>
          {people.map((p) => (
            <label key={p.id}>
              <input type="checkbox" checked={splitWith.includes(p.id)} onChange={(e) => setSplitWith((prev) => (e.target.checked ? [...prev, p.id] : prev.filter((id) => id !== p.id)))} /> {p.name}
            </label>
          ))}
        </fieldset>
        <div className="bill-actions">
          <button type="submit" className="primary-button small">{saved ? "Save the bill" : "Make the bill"}</button>
          {saved && <button type="button" className="outline-button" onClick={() => actions.clearBill()}>Clear the bill</button>}
        </div>
      </form>
      {saved && (
        <div aria-label="Paid up" className="bill-paid">
          <p className="panel-label">Paid up (the person who paid can tick anyone here; everyone else ticks their own share above):</p>
          {people.map((p) => (
            <label key={p.id}>
              <input
                type="checkbox"
                checked={saved.paidUp.includes(p.id)}
                onChange={(e) => {
                  const paidUp = e.target.checked ? [...new Set([...saved.paidUp, p.id])] : saved.paidUp.filter((id) => id !== p.id);
                  void actions.saveBill({ totalCents: saved.items.reduce((s, i) => s + i.cents, 0), tipCents: saved.tipCents, taxCents: saved.taxCents, paidBy: saved.paidBy, splitWith: saved.items[0]?.sharedBy ?? [], paidUp });
                }}
              />{" "}
              {p.name}
            </label>
          ))}
        </div>
      )}
      {message && <p role="status">{message}</p>}
    </section>
  );
}
