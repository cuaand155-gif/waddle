// Waddle Eats prototype page: your taste, solo picks and the group blend.
// Phase 1 keeps everything on this device (localStorage) and uses sample
// places. Every name a person types is set with textContent.

import { DIETS, VIBES, blend, normalizeProfile, recommend, updateFairness } from "./lib/taste.js";
import { AREAS, CUISINES, SAMPLE_NOTICE, SAMPLE_PLACES } from "./lib/sample-places.js";

const STORAGE_KEY = "waddle-eats";
const PRICE_LABELS = { 1: "$", 2: "$$", 3: "$$$", 4: "$$$$" };
const LEVEL_CYCLE = [0, 1, 2, -1];
const LEVEL_WORDS = { 0: "", 1: "like", 2: "love", "-1": "not for me" };

const $ = (id) => document.getElementById(id);

function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key === "text") node.textContent = value;
    else if (key === "dataset") Object.assign(node.dataset, value);
    else if (key in node && typeof value !== "string") node[key] = value;
    else node.setAttribute(key, value);
  }
  for (const child of [].concat(children)) if (child) node.append(child);
  return node;
}

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    return {
      me: normalizeProfile({ name: "You", ...saved.me, id: "me" }),
      friends: Array.isArray(saved.friends) ? saved.friends.slice(0, 11).map(normalizeProfile) : [],
      coming: Array.isArray(saved.coming) ? saved.coming : [],
      fairness: saved.fairness && typeof saved.fairness === "object" ? saved.fairness : {},
    };
  } catch {
    return { me: normalizeProfile({ name: "You", id: "me" }), friends: [], coming: [], fairness: {} };
  }
}

const state = loadState();
let lastShortlist = [];

function save() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

/** Renders a taste editor into `root`, editing `draft` in place and calling onChange. */
function tasteEditor(root, draft, onChange) {
  root.replaceChildren();
  const changed = () => onChange?.(draft);

  const area = el("select", { name: "area" }, [el("option", { value: "", text: "Anywhere" })]);
  for (const [key, info] of Object.entries(AREAS)) area.append(el("option", { value: key, text: info.label }));
  area.value = draft.area || "";
  area.addEventListener("change", () => { draft.area = area.value || null; changed(); });

  const km = el("select", { name: "maxKm" });
  for (const [value, label] of [["", "Any distance"], ["2", "Under 2 km"], ["5", "Under 5 km"], ["10", "Under 10 km"], ["20", "Under 20 km"]]) {
    km.append(el("option", { value, text: label }));
  }
  km.value = draft.maxKm ? String(draft.maxKm) : "";
  km.addEventListener("change", () => { draft.maxKm = km.value ? Number(km.value) : null; changed(); });

  const budget = el("select", { name: "budget" });
  for (const level of [1, 2, 3, 4]) budget.append(el("option", { value: String(level), text: `Up to ${PRICE_LABELS[level]}` }));
  budget.value = String(draft.budget);
  budget.addEventListener("change", () => { draft.budget = Number(budget.value); changed(); });

  root.append(el("div", { class: "eats-grid" }, [
    el("label", { class: "eats-field" }, ["Usually coming from", area]),
    el("label", { class: "eats-field" }, ["How far you'll go", km]),
    el("label", { class: "eats-field" }, ["Budget per person", budget]),
  ]));

  const dietRow = el("div", { class: "chip-row" });
  for (const diet of DIETS) {
    const chip = el("button", { type: "button", class: "chip", text: diet, "aria-pressed": String(draft.diet.includes(diet)) });
    chip.addEventListener("click", () => {
      draft.diet = draft.diet.includes(diet) ? draft.diet.filter((d) => d !== diet) : [...draft.diet, diet];
      chip.setAttribute("aria-pressed", String(draft.diet.includes(diet)));
      changed();
    });
    dietRow.append(chip);
  }
  root.append(el("p", { class: "eats-group-label", text: "Must have (diet)" }), dietRow);

  const cuisineRow = el("div", { class: "chip-row" });
  for (const cuisine of CUISINES) {
    const chip = el("button", { type: "button", class: "chip" });
    const paint = () => {
      const level = draft.cuisines[cuisine] ?? 0;
      chip.dataset.level = String(level);
      chip.textContent = LEVEL_WORDS[level] ? `${cuisine} · ${LEVEL_WORDS[level]}` : cuisine;
      chip.setAttribute("aria-label", `${cuisine}: ${LEVEL_WORDS[level] || "no preference"}`);
    };
    chip.addEventListener("click", () => {
      const level = draft.cuisines[cuisine] ?? 0;
      const next = LEVEL_CYCLE[(LEVEL_CYCLE.indexOf(level) + 1) % LEVEL_CYCLE.length];
      if (next === 0) delete draft.cuisines[cuisine];
      else draft.cuisines[cuisine] = next;
      paint();
      changed();
    });
    paint();
    cuisineRow.append(chip);
  }
  root.append(
    el("p", { class: "eats-group-label", text: "Food you like" }),
    cuisineRow,
    el("p", { class: "chip-legend", text: "Tap to cycle: like, love, not for me, back to no preference." }),
  );

  const vibeRow = el("div", { class: "chip-row" });
  for (const vibe of VIBES) {
    const chip = el("button", { type: "button", class: "chip", text: vibe, "aria-pressed": String(draft.vibes.includes(vibe)) });
    chip.addEventListener("click", () => {
      draft.vibes = draft.vibes.includes(vibe) ? draft.vibes.filter((v) => v !== vibe) : [...draft.vibes, vibe];
      chip.setAttribute("aria-pressed", String(draft.vibes.includes(vibe)));
      changed();
    });
    vibeRow.append(chip);
  }
  root.append(el("p", { class: "eats-group-label", text: "Vibes you enjoy" }), vibeRow);
}

function placeMeta(place) {
  return `${place.cuisines.join(", ")} · ${PRICE_LABELS[place.price]} · ${AREAS[place.area]?.label ?? ""}`;
}

function renderForYou() {
  const list = $("forYouList");
  list.replaceChildren();
  const me = normalizeProfile(state.me);
  if (!me.known) {
    list.append(el("li", { class: "eats-empty", text: "Mark a few foods you like above and your picks show up here." }));
    return;
  }
  const picks = recommend(me, SAMPLE_PLACES, { areas: AREAS, limit: 8 });
  if (!picks.length) {
    list.append(el("li", { class: "eats-empty", text: "Nothing fits all your rules. Try a wider distance or budget." }));
    return;
  }
  for (const pick of picks) {
    const why = pick.reasons.length ? `Why: ${pick.reasons.join(", ")}` : "Fits your rules";
    list.append(el("li", { class: "place" }, [
      el("div", { class: "place-head" }, [
        el("span", { class: "place-name", text: pick.place.name }),
        el("span", { class: "place-meta", text: `${pick.score}% match` }),
      ]),
      el("span", { class: "place-meta", text: placeMeta(pick.place) }),
      el("span", { class: "place-why", text: why }),
    ]));
  }
}

function people() {
  return [state.me, ...state.friends];
}

function renderPeople() {
  const list = $("peopleList");
  list.replaceChildren();
  for (const person of people()) {
    const isMe = person.id === "me";
    const box = el("input", { type: "checkbox", checked: isMe || state.coming.includes(person.id), disabled: isMe });
    box.addEventListener("change", () => {
      state.coming = box.checked ? [...new Set([...state.coming, person.id])] : state.coming.filter((id) => id !== person.id);
      save();
    });
    const note = isMe ? "you" : person.known ? "taste saved" : "taste unknown";
    const row = el("li", { class: "person" }, [
      el("label", {}, [box, el("span", { text: isMe ? "You" : person.name }), el("small", { text: note })]),
    ]);
    if (!isMe) {
      const edit = el("button", { type: "button", class: "text-button", text: "Edit" });
      edit.addEventListener("click", () => openFriend(person));
      row.append(edit);
    }
    list.append(row);
  }
}

function renderBlend() {
  const list = $("blendList");
  const status = $("blendStatus");
  list.replaceChildren();
  const going = people().filter((p) => p.id === "me" || state.coming.includes(p.id));
  if (going.length < 2) {
    status.textContent = "Tick at least one friend to find places for the group.";
    lastShortlist = [];
    return;
  }
  const result = blend(going, SAMPLE_PLACES, { areas: AREAS, fairness: state.fairness });
  lastShortlist = result.shortlist;
  const parts = [`${result.shortlist.length} places for ${going.length} people.`];
  if (result.filtered) parts.push(`${result.filtered} left out by someone's must-haves.`);
  if (result.unknown.length) parts.push(`We don't know ${result.unknown.join(", ")}'s taste yet.`);
  status.textContent = parts.join(" ");
  if (!result.shortlist.length) {
    list.append(el("li", { class: "eats-empty", text: "No place fits everyone's must-haves. Someone may need a wider distance or budget." }));
    return;
  }
  for (const entry of result.shortlist) {
    const matches = el("div", { class: "match-row" }, entry.members.map((m) => el("span", {
      class: "match",
      dataset: { label: m.label },
      text: `${m.id === "me" ? "You" : m.name}: ${m.label}`,
    })));
    const pick = el("button", { type: "button", class: "outline-button", text: "We're going here" });
    pick.addEventListener("click", () => {
      state.fairness = updateFairness(state.fairness, going, lastShortlist, entry.place.id);
      save();
      status.textContent = `Picked ${entry.place.name}. Next time, anyone who wasn't keen gets a small boost.`;
    });
    list.append(el("li", { class: "place" }, [
      el("div", { class: "place-head" }, [
        el("span", { class: "place-name", text: entry.place.name }),
        el("span", { class: "place-meta", text: `${entry.groupScore}% group match` }),
      ]),
      el("span", { class: "place-meta", text: placeMeta(entry.place) }),
      el("span", { class: "place-why", text: entry.why }),
      matches,
      el("div", {}, [pick]),
    ]));
  }
}

let editingFriend = null;
let friendDraft = null;

function openFriend(friend = null) {
  editingFriend = friend;
  friendDraft = structuredClone(friend ?? normalizeProfile({ name: "", known: false }));
  $("friendDialogTitle").textContent = friend ? "Edit friend" : "Add a friend";
  $("friendName").value = friend?.name ?? "";
  $("friendRemove").hidden = !friend;
  tasteEditor($("friendTaste"), friendDraft);
  $("friendDialog").showModal();
}

$("friendForm").addEventListener("submit", (event) => {
  const name = $("friendName").value.trim();
  if (!name) {
    event.preventDefault();
    return;
  }
  const id = editingFriend?.id ?? `f-${Date.now().toString(36)}`;
  const profile = normalizeProfile({ ...friendDraft, name, id, known: undefined });
  if (editingFriend) state.friends = state.friends.map((f) => (f.id === id ? profile : f));
  else {
    state.friends = [...state.friends, profile].slice(0, 11);
    state.coming = [...new Set([...state.coming, id])];
  }
  save();
  renderPeople();
});
$("friendCancel").addEventListener("click", () => $("friendDialog").close());
$("friendRemove").addEventListener("click", () => {
  if (!editingFriend) return;
  state.friends = state.friends.filter((f) => f.id !== editingFriend.id);
  state.coming = state.coming.filter((id) => id !== editingFriend.id);
  save();
  $("friendDialog").close();
  renderPeople();
  renderBlend();
});
$("addFriendButton").addEventListener("click", () => openFriend());
$("blendButton").addEventListener("click", renderBlend);

$("sampleNotice").textContent = SAMPLE_NOTICE;
tasteEditor($("myTaste"), state.me, (draft) => {
  state.me = normalizeProfile({ ...draft, id: "me", known: undefined });
  Object.assign(draft, state.me);
  save();
  renderForYou();
});
renderForYou();
renderPeople();
