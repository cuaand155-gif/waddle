// Food ideas from Tablemate for this plan (lib/food.js): your own loved and want-to-go places
// (only if you turned the link on in Tablemate), and the shortlist of a Tablemate group this
// plan is linked to. Adding a place or picking one puts it on the plan like any other place.
import { useState } from "react";
import { actions, useWaddle } from "@/lib/store";

type Pick = { name: string; address: string; externalId: string; source: string };
type Loaded = { linked: Pick[] | null; group: Pick[] | null; error?: string } | undefined;

export function FoodPicks() {
  const snapshot = useWaddle();
  const food = snapshot?.food;
  const [loaded, setLoaded] = useState<Loaded>(undefined);
  const [blendInput, setBlendInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  if (!snapshot?.card || !food) return null;
  if (snapshot.guest) return null;

  async function load() {
    setBusy(true);
    setMessage("");
    try {
      const result = (await actions.loadTablemate(food?.blendId || null)) as Loaded;
      setLoaded(result);
      if (result?.error) setMessage(result.error);
    } finally {
      setBusy(false);
    }
  }

  async function useGroup() {
    const ok = await actions.setFoodBlend(blendInput);
    if (ok === false) return setMessage("That isn't a Tablemate group id.");
    setBlendInput("");
    setMessage("Linked. Loading the group's picks…");
    await load();
  }

  return (
    <section className="food-picks" aria-label="Food from Tablemate" style={{ display: "grid", gap: 12, padding: 12 }}>
      <h3 style={{ margin: 0 }}>Food from Tablemate</h3>
      <button type="button" disabled={busy} onClick={() => void load()}>Load food ideas</button>

      {loaded?.linked && (
        <div aria-label="Your places">
          <p style={{ margin: "4px 0" }}>Your loved and want-to-go places</p>
          {loaded.linked.length === 0 ? (
            <p>Nothing yet. Turn on "Share my places with Waddle" in Tablemate to see them here.</p>
          ) : (
            <ul style={{ display: "grid", gap: 6, padding: 0, listStyle: "none" }}>
              {loaded.linked.map((pick) => (
                <li key={pick.externalId || pick.name} style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                  <span>{pick.name}{pick.address ? <small> · {pick.address}</small> : null}</span>
                  <button type="button" onClick={() => void actions.addTablematePicks([pick])}>Add to plan</button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div aria-label="Group picks" style={{ display: "grid", gap: 6 }}>
        <p style={{ margin: "4px 0" }}>Group picks{food.blendId ? "" : " (link a Tablemate group first)"}</p>
        <form style={{ display: "flex", gap: 6, flexWrap: "wrap" }} onSubmit={(e) => { e.preventDefault(); void useGroup(); }}>
          <input aria-label="Tablemate group id" placeholder="Tablemate group id" value={blendInput} onChange={(e) => setBlendInput(e.target.value)} />
          <button type="submit" disabled={!blendInput.trim()}>Use this group</button>
        </form>
        {loaded?.group && (
          loaded.group.length === 0 ? (
            <p>Nothing yet. Two people in the group need to say they're coming.</p>
          ) : (
            <ul style={{ display: "grid", gap: 6, padding: 0, listStyle: "none" }}>
              {loaded.group.map((pick) => (
                <li key={pick.externalId || pick.name} style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                  <span>{pick.name}{pick.address ? <small> · {pick.address}</small> : null}</span>
                  <button type="button" onClick={() => void actions.pickTablemateGroupPlace(pick)}>Pick this</button>
                </li>
              ))}
            </ul>
          )
        )}
      </div>
      {message && <p role="status">{message}</p>}
    </section>
  );
}
