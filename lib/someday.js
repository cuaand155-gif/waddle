// Someday: a friend group's shared bucket list of things they'd like to do one day.
//
// Items are ideas, not plans. Any member can add an item or vote for one (one vote
// per member, tap again to take it back). The person who added an item, or the group
// owner, can archive it. An item can be marked done, which keeps it in the list as a
// memory. Duplicate titles are refused, case-insensitively.
//
// Guests see the titles, notes and vote counts, never who voted or who added an item.
// Pure logic: no storage, no network. Imported by the browser and the API, so keep it
// dependency-free. Behind the `someday` flag in lib/flags.js until a screen exists.

export const SOMEDAY_LIMIT = 100;
export const TITLE_MAX = 80;
export const NOTE_MAX = 200;

// What kind of thing an item is. Kept optional: an item without a kind is still valid.
export const BUCKET_KINDS = [
  { key: "place", label: "Place to visit" },
  { key: "film", label: "Film or show" },
  { key: "book", label: "Book" },
  { key: "restaurant", label: "Restaurant" },
  { key: "concert", label: "Concert" },
  { key: "experience", label: "Experience" },
  { key: "skill", label: "Skill to learn" },
  { key: "game", label: "Game to play" },
  { key: "dream", label: "Dream or milestone" },
];
const KIND_KEYS = BUCKET_KINDS.map((kind) => kind.key);

// Optional rough cost, shown as dollar signs. Never a price.
export const COST_BANDS = ["$", "$$", "$$$", "$$$$"];

// A member can suggest a change to an item; an organizer or the owner accepts or declines it.
export const PROPOSALS_MAX = 5;

const idPattern = /^[a-zA-Z0-9_-]{1,64}$/;
const validDate = (value) => typeof value === "string" && Number.isFinite(Date.parse(value));
// A calendar day the group would like to do it by, as YYYY-MM-DD.
const validWishDate = (value) => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && validDate(value);

function clean(value, max) {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim().slice(0, max);
}

/** The fields a proposal may change. Only the ones given are kept. */
function cleanChanges(raw) {
  const out = {};
  if (!raw || typeof raw !== "object") return out;
  if ("title" in raw) {
    const title = clean(raw.title, TITLE_MAX);
    if (title) out.title = title;
  }
  if ("note" in raw) out.note = clean(raw.note, NOTE_MAX);
  if ("kind" in raw && (raw.kind === "" || KIND_KEYS.includes(raw.kind))) out.kind = raw.kind;
  if ("wishDate" in raw && (raw.wishDate === "" || validWishDate(raw.wishDate))) out.wishDate = raw.wishDate;
  if ("costBand" in raw && (raw.costBand === "" || COST_BANDS.includes(raw.costBand))) out.costBand = raw.costBand;
  return out;
}

function normalizeProposals(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    if (typeof entry.id !== "string" || !idPattern.test(entry.id)) continue;
    if (typeof entry.by !== "string" || !idPattern.test(entry.by) || !validDate(entry.at)) continue;
    const changes = cleanChanges(entry.changes);
    if (!Object.keys(changes).length) continue;
    out.push({ id: entry.id, by: entry.by, at: entry.at, changes });
    if (out.length >= PROPOSALS_MAX) break;
  }
  return out;
}

function cleanItem(raw) {
  if (!raw || typeof raw !== "object") return null;
  if (typeof raw.id !== "string" || !idPattern.test(raw.id)) return null;
  const title = clean(raw.title, TITLE_MAX);
  if (!title) return null;
  const votes = Array.isArray(raw.votes)
    ? [...new Set(raw.votes.filter((id) => typeof id === "string" && idPattern.test(id)))]
    : [];
  return {
    id: raw.id,
    title,
    note: clean(raw.note, NOTE_MAX),
    kind: KIND_KEYS.includes(raw.kind) ? raw.kind : "",
    wishDate: validWishDate(raw.wishDate) ? raw.wishDate : "",
    costBand: COST_BANDS.includes(raw.costBand) ? raw.costBand : "",
    addedBy: typeof raw.addedBy === "string" && idPattern.test(raw.addedBy) ? raw.addedBy : "",
    planId: typeof raw.planId === "string" && idPattern.test(raw.planId) ? raw.planId : "",
    addedAt: validDate(raw.addedAt) ? raw.addedAt : "",
    votes,
    doneAt: validDate(raw.doneAt) ? raw.doneAt : "",
    // Completion evidence: a short "how it went" line, only meaningful on a done item.
    doneNote: raw.doneAt && validDate(raw.doneAt) ? clean(raw.doneNote, NOTE_MAX) : "",
    archived: raw.archived === true,
    // The organizer who will look after this idea (a member id). Only an organizer or the owner sets it.
    organizerId: typeof raw.organizerId === "string" && idPattern.test(raw.organizerId) ? raw.organizerId : "",
    // Suggested changes waiting for an organizer or the owner.
    proposals: normalizeProposals(raw.proposals),
  };
}

/** Read a stored list. Bad entries are dropped; the list is capped at SOMEDAY_LIMIT. */
export function normalizeSomeday(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  const items = [];
  for (const entry of raw) {
    const item = cleanItem(entry);
    if (!item || seen.has(item.id)) continue;
    seen.add(item.id);
    items.push(item);
    if (items.length >= SOMEDAY_LIMIT) break;
  }
  return items;
}

/** Add an item. Returns { list, item } or { error }. */
export function addSomeday(list, { id, title, note = "", kind = "", wishDate = "", costBand = "", memberId, now }) {
  const current = normalizeSomeday(list);
  const cleanTitle = clean(title, TITLE_MAX);
  if (!cleanTitle) return { error: "Give it a name first." };
  if (!validDate(now)) return { error: "Missing time." };
  if (!idPattern.test(String(id || ""))) return { error: "Bad id." };
  if (!idPattern.test(String(memberId || ""))) return { error: "Only members can add to the list." };
  if (current.length >= SOMEDAY_LIMIT) return { error: "The list is full. Archive something first." };
  const lower = cleanTitle.toLowerCase();
  if (current.some((item) => !item.archived && item.title.toLowerCase() === lower)) {
    return { error: "That's already on the list." };
  }
  const item = cleanItem({ id, title: cleanTitle, note, kind, wishDate, costBand, addedBy: memberId, addedAt: now, votes: [] });
  return { list: [...current, item], item };
}

/** Toggle one member's vote. Returns the new list. */
export function toggleSomedayVote(list, itemId, memberId) {
  return normalizeSomeday(list).map((item) => {
    if (item.id !== itemId || item.archived) return item;
    const has = item.votes.includes(memberId);
    return { ...item, votes: has ? item.votes.filter((id) => id !== memberId) : [...item.votes, memberId] };
  });
}

/** Archive an item. Only its adder or the group owner may. Returns { list } or { error }. */
export function archiveSomeday(list, itemId, { memberId, ownerId }) {
  const current = normalizeSomeday(list);
  const target = current.find((item) => item.id === itemId);
  if (!target) return { error: "That item is gone." };
  if (memberId !== target.addedBy && memberId !== ownerId) return { error: "Only who added it, or the owner, can archive it." };
  return { list: current.map((item) => (item.id === itemId ? { ...item, archived: true } : item)) };
}

/** Mark an item done. It stays in the list as a memory. Returns the new list. */
export function markSomedayDone(list, itemId, now) {
  if (!validDate(now)) return normalizeSomeday(list);
  return normalizeSomeday(list).map((item) =>
    item.id === itemId && !item.archived && !item.doneAt ? { ...item, doneAt: now } : item,
  );
}

/** Undo a done mark (and its note). Returns the new list. */
export function reopenSomeday(list, itemId) {
  return normalizeSomeday(list).map((item) => (item.id === itemId && !item.archived && item.doneAt ? { ...item, doneAt: "", doneNote: "" } : item));
}

/** Save how a done item went. An empty text clears it. Only done, unarchived items take a note. */
export function addSomedayEvidence(list, itemId, text) {
  const note = clean(text, NOTE_MAX);
  return normalizeSomeday(list).map((item) => (item.id === itemId && !item.archived && item.doneAt ? { ...item, doneNote: note } : item));
}

/**
 * Ranking: open items first, most votes first, then the oldest; done items after,
 * most recently done first. Pure: returns a new array.
 */
export function rankSomeday(list) {
  const items = normalizeSomeday(list).filter((item) => !item.archived);
  const open = items.filter((item) => !item.doneAt).sort((a, b) => b.votes.length - a.votes.length || String(a.addedAt).localeCompare(String(b.addedAt)));
  const done = items.filter((item) => item.doneAt).sort((a, b) => String(b.doneAt).localeCompare(String(a.doneAt)));
  return [...open, ...done];
}

/** What a guest may see, ranked: no voter ids and no adder ids. Archived items are left out. */
export function guestSomedayView(list) {
  return rankSomeday(list).map(({ id, title, note, kind, wishDate, costBand, addedAt, doneAt, doneNote, votes }) => ({ id, title, note, kind, wishDate, costBand, addedAt, doneAt, doneNote, voteCount: votes.length }));
}

/**
 * Pick (or clear, with "") the organizer of one item. Only an organizer or the owner may do it;
 * the caller says whether they can organize (see canOrganize in api/workspace.js).
 */
export function setSomedayOrganizer(list, itemId, organizerId, canOrganizeNow) {
  if (!canOrganizeNow) return { error: "Only an organizer can pick the organizer." };
  if (organizerId && !idPattern.test(String(organizerId))) return { error: "Bad member id." };
  const current = normalizeSomeday(list);
  const target = current.find((item) => item.id === itemId && !item.archived);
  if (!target) return { error: "That idea is gone." };
  return { list: current.map((item) => (item.id === itemId ? { ...item, organizerId: organizerId || "" } : item)) };
}

/**
 * Server rule for a save: a member who cannot organize keeps each item's stored organizer,
 * and a new item they add gets none. Organizers and the owner may change it.
 */
export function mergeSomedayOrganizers(storedList, incomingList, canOrganizeNow) {
  const stored = new Map(normalizeSomeday(storedList).map((item) => [item.id, item]));
  return normalizeSomeday(incomingList).map((item) => {
    if (canOrganizeNow) return item;
    const before = stored.get(item.id);
    return { ...item, organizerId: before ? before.organizerId : "" };
  });
}

const titleTaken = (list, title, itemId) => {
  const lower = title.toLowerCase();
  return list.some((item) => item.id !== itemId && !item.archived && item.title.toLowerCase() === lower);
};

/** A member suggests a change to one idea. Nothing changes until an organizer or the owner accepts it. */
export function proposeSomedayChange(list, itemId, changes, { id, memberId, now }) {
  const current = normalizeSomeday(list);
  if (!idPattern.test(String(id || ""))) return { error: "Bad id." };
  if (!idPattern.test(String(memberId || ""))) return { error: "Only members can suggest changes." };
  if (!validDate(now)) return { error: "Missing time." };
  const item = current.find((entry) => entry.id === itemId && !entry.archived);
  if (!item) return { error: "That idea is gone." };
  const clean = cleanChanges(changes);
  if (!Object.keys(clean).length) return { error: "Nothing to change." };
  if (clean.title && titleTaken(current, clean.title, itemId)) return { error: "That's already on the list." };
  if (item.proposals.length >= PROPOSALS_MAX) return { error: "This idea has enough suggestions. Ask an organizer to decide them." };
  const proposal = { id, by: memberId, at: now, changes: clean };
  return {
    list: current.map((entry) => (entry.id === itemId ? { ...entry, proposals: [...entry.proposals, proposal] } : entry)),
    proposal,
  };
}

/** An organizer or the owner accepts (applies the change) or declines one suggestion. */
export function decideSomedayProposal(list, itemId, proposalId, accept, canOrganizeNow) {
  if (!canOrganizeNow) return { error: "Only an organizer or the owner can decide a suggestion." };
  const current = normalizeSomeday(list);
  const item = current.find((entry) => entry.id === itemId && !entry.archived);
  const proposal = item?.proposals.find((entry) => entry.id === proposalId);
  if (!item || !proposal) return { error: "That suggestion is gone." };
  const rest = item.proposals.filter((entry) => entry.id !== proposalId);
  let updated = { ...item, proposals: rest };
  if (accept) {
    if (proposal.changes.title && titleTaken(current, proposal.changes.title, itemId)) return { error: "That's already on the list." };
    const applied = cleanItem({ ...item, ...proposal.changes, proposals: rest });
    if (!applied) return { error: "That change can't be applied." };
    updated = applied;
  }
  return { list: current.map((entry) => (entry.id === itemId ? updated : entry)) };
}

/**
 * Server rule for a save: members may add their own suggestions and nothing else about them.
 * Organizers and the owner may accept or decline any.
 */
export function mergeSomedayProposals(storedList, incomingList, canOrganizeNow, callerId) {
  const stored = new Map(normalizeSomeday(storedList).map((item) => [item.id, item]));
  return normalizeSomeday(incomingList).map((item) => {
    if (canOrganizeNow) return item;
    const before = stored.get(item.id);
    const known = new Set((before?.proposals || []).map((entry) => entry.id));
    const added = item.proposals.filter((entry) => !known.has(entry.id) && callerId && entry.by === callerId);
    return { ...item, proposals: [...(before?.proposals || []), ...added].slice(0, PROPOSALS_MAX) };
  });
}
