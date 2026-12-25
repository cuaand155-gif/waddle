// Friendship upkeep: private notes about your friends and gentle reminders to
// stay in touch (from the Constellations plan, folded into Waddle).
//
// Everything here is yours alone. It never reaches the friend, a group, a
// guest, a booking page, a link preview or a notification about them. It is
// kept on this device (localStorage "waddle-upkeep") and, when signed in, in
// a row only you can read (table friend_upkeep, see supabase/schema.sql).
//
//   upkeep = {
//     people: { [friendUserId]: {
//       note,                       your own words, at most 1000 characters
//       birthday: { month, day, year? }   the year is optional
//       interests: ["climbing", …]  at most 10
//       cadence: "none" | "2w" | "monthly" | "quarterly"   how often you'd like to catch up
//       pausedUntil?, snoozedUntil? "YYYY-MM-DD": no reconnect nudge before then
//       updatedAt
//     } },
//     followUps: [{ id, friendId, text, due: "YYYY-MM-DD", done }],   "ask how the interview went"
//     removed: { "p:<friendId>" | "f:<followUpId>": ISO },   deletions, so syncing never brings them back
//     leapDay: "feb28" | "mar1",    when a Feb 29 birthday is marked in other years
//     updatedAt
//   }
//
// Rules from the plan: nothing contacts anyone by itself; no score, rank or
// "relationship health"; a friend you have no history with is unknown, never
// "neglected"; every suggestion says why it is there and can be snoozed,
// paused or turned off.

export const CADENCES = [
  { key: "none", label: "No reminder", days: 0 },
  { key: "2w", label: "Every 2 weeks", days: 14 },
  { key: "monthly", label: "Every month", days: 30 },
  { key: "quarterly", label: "Every 3 months", days: 91 },
];
export const UPKEEP_LIMITS = { note: 1000, interests: 10, interest: 40, followUps: 60, followUp: 140, people: 300 };
export const UPKEEP_STORAGE = "waddle-upkeep";

const DAY_MS = 86400000;
const text = (value, max) => (typeof value === "string" ? value.replace(/[^\S\n]+/g, " ").trim().slice(0, max) : "");
const cadenceKeys = new Set(CADENCES.map((entry) => entry.key));

export function dayString(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return "";
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value ? "" : value;
}

const validIso = (value) => (value && !Number.isNaN(new Date(value).getTime()) ? new Date(value).toISOString() : "");

/** A birthday with an optional year. Feb 29 is allowed (year or not). */
export function normalizeBirthday(value) {
  const month = Number(value?.month);
  const day = Number(value?.day);
  if (!Number.isInteger(month) || month < 1 || month > 12 || !Number.isInteger(day) || day < 1) return null;
  const max = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  if (day > max) return null;
  const year = Number(value?.year);
  const withYear = Number.isInteger(year) && year >= 1900 && year <= 2100;
  if (withYear && month === 2 && day === 29 && !isLeap(year)) return null;
  return { month, day, ...(withYear ? { year } : {}) };
}

function isLeap(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function normalizePerson(raw) {
  if (!raw || typeof raw !== "object") return null;
  const note = typeof raw.note === "string" ? raw.note.trim().slice(0, UPKEEP_LIMITS.note) : "";
  const birthday = normalizeBirthday(raw.birthday);
  const interests = [...new Set((Array.isArray(raw.interests) ? raw.interests : []).map((entry) => text(entry, UPKEEP_LIMITS.interest)).filter(Boolean))].slice(0, UPKEEP_LIMITS.interests);
  const cadence = cadenceKeys.has(raw.cadence) ? raw.cadence : "none";
  const person = {
    ...(note ? { note } : {}),
    ...(birthday ? { birthday } : {}),
    ...(interests.length ? { interests } : {}),
    cadence,
    ...(dayString(raw.pausedUntil) ? { pausedUntil: raw.pausedUntil } : {}),
    ...(dayString(raw.snoozedUntil) ? { snoozedUntil: raw.snoozedUntil } : {}),
    updatedAt: validIso(raw.updatedAt) || new Date(0).toISOString(),
  };
  return person;
}

export function normalizeUpkeep(raw) {
  const people = {};
  const entries = raw?.people && typeof raw.people === "object" ? Object.entries(raw.people) : [];
  for (const [id, value] of entries.slice(0, UPKEEP_LIMITS.people)) {
    const key = text(id, 64);
    const person = key && normalizePerson(value);
    if (person) people[key] = person;
  }
  const seen = new Set();
  const followUps = [];
  for (const entry of Array.isArray(raw?.followUps) ? raw.followUps : []) {
    const id = text(entry?.id, 40);
    const friendId = text(entry?.friendId, 64);
    const body = text(entry?.text, UPKEEP_LIMITS.followUp);
    if (!id || !friendId || !body || seen.has(id)) continue;
    seen.add(id);
    followUps.push({ id, friendId, text: body, ...(dayString(entry.due) ? { due: entry.due } : {}), done: entry.done === true, updatedAt: validIso(entry.updatedAt) || new Date(0).toISOString() });
    if (followUps.length >= UPKEEP_LIMITS.followUps) break;
  }
  // What was deleted and when, so a deletion on one device isn't undone by the other copy.
  const removed = {};
  for (const [key, at] of Object.entries(raw?.removed && typeof raw.removed === "object" ? raw.removed : {}).slice(-200)) {
    if (/^[pf]:.{1,64}$/.test(key) && validIso(at)) removed[key] = validIso(at);
  }
  return {
    people,
    followUps,
    removed,
    leapDay: raw?.leapDay === "mar1" ? "mar1" : "feb28",
    updatedAt: validIso(raw?.updatedAt) || new Date(0).toISOString(),
  };
}

/** Changes one friend's entry and stamps the time. */
export function updatePerson(upkeep, friendId, changes, now = new Date()) {
  const current = upkeep.people[friendId] || { cadence: "none" };
  const person = normalizePerson({ ...current, ...changes, updatedAt: now.toISOString() });
  return { ...upkeep, people: { ...upkeep.people, [friendId]: person }, updatedAt: now.toISOString() };
}

export function addFollowUp(upkeep, { id, friendId, text: body, due }, now = new Date()) {
  const clean = text(body, UPKEEP_LIMITS.followUp);
  if (!clean || !friendId) return upkeep;
  const entry = { id, friendId, text: clean, ...(dayString(due) ? { due } : {}), done: false, updatedAt: now.toISOString() };
  return { ...upkeep, followUps: [...upkeep.followUps, entry].slice(-UPKEEP_LIMITS.followUps), updatedAt: now.toISOString() };
}

export function setFollowUpDone(upkeep, id, done = true, now = new Date()) {
  return { ...upkeep, followUps: upkeep.followUps.map((item) => (item.id === id ? { ...item, done, updatedAt: now.toISOString() } : item)), updatedAt: now.toISOString() };
}

export function removeFollowUp(upkeep, id, now = new Date()) {
  return { ...upkeep, followUps: upkeep.followUps.filter((item) => item.id !== id), removed: { ...upkeep.removed, [`f:${id}`]: now.toISOString() }, updatedAt: now.toISOString() };
}

/** Drops everything about one friend (for "forget this person" or an unfriend). */
export function forgetPerson(upkeep, friendId, now = new Date()) {
  const { [friendId]: _gone, ...people } = upkeep.people;
  const removed = { ...upkeep.removed, [`p:${friendId}`]: now.toISOString() };
  for (const item of upkeep.followUps) if (item.friendId === friendId) removed[`f:${item.id}`] = now.toISOString();
  return { ...upkeep, people, followUps: upkeep.followUps.filter((item) => item.friendId !== friendId), removed, updatedAt: now.toISOString() };
}

/** Local calendar day "YYYY-MM-DD" for `now` (the device's own day). */
export function localDay(now = new Date()) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

const dayNumber = (day) => Date.parse(`${day}T00:00:00Z`) / DAY_MS;

/**
 * The next birthday on or after `today` ("YYYY-MM-DD"), as { day, inDays, turning? }.
 * A Feb 29 birthday falls on Feb 28 or Mar 1 in other years, as you choose.
 */
export function nextBirthday(birthday, today, leapDay = "feb28") {
  const date = normalizeBirthday(birthday);
  if (!date || !dayString(today)) return null;
  const year = Number(today.slice(0, 4));
  const pad = (n) => String(n).padStart(2, "0");
  const on = (y) => {
    if (date.month === 2 && date.day === 29 && !isLeap(y)) return leapDay === "mar1" ? `${y}-03-01` : `${y}-02-28`;
    return `${y}-${pad(date.month)}-${pad(date.day)}`;
  };
  let day = on(year);
  if (day < today) day = on(year + 1);
  const inDays = dayNumber(day) - dayNumber(today);
  const turning = date.year ? Number(day.slice(0, 4)) - date.year : null;
  return { day, inDays, ...(turning ? { turning } : {}) };
}

/**
 * What to show on "Today": birthdays coming up, follow-ups due, and friends
 * you asked to be reminded about when it has been longer than you wanted.
 * `friends` = [{ id, name }], `lastSeen` = { [friendId]: ISO of the last time
 * together, from Waddle's own hangout history } (missing = unknown).
 * Each item says why it is there. Nothing here contacts anyone.
 */
export function upkeepSuggestions(upkeep, friends, lastSeen = {}, { now = new Date(), birthdayDays = 14, limit = 6 } = {}) {
  const today = localDay(now);
  const names = new Map((friends || []).map((friend) => [friend.id, friend.name]));
  const items = [];
  for (const [friendId, person] of Object.entries(upkeep.people)) {
    const name = names.get(friendId);
    if (!name) continue; // only current friends
    const birthday = person.birthday && nextBirthday(person.birthday, today, upkeep.leapDay);
    if (birthday && birthday.inDays <= birthdayDays) {
      items.push({
        kind: "birthday",
        friendId,
        name,
        sortKey: birthday.inDays,
        title: birthday.inDays === 0 ? `${name}'s birthday is today` : `${name}'s birthday in ${birthday.inDays} ${birthday.inDays === 1 ? "day" : "days"}`,
        why: birthday.turning ? `Turning ${birthday.turning}. You saved this birthday.` : "You saved this birthday.",
      });
    }
    const cadence = CADENCES.find((entry) => entry.key === person.cadence);
    const quiet = [person.pausedUntil, person.snoozedUntil].some((day) => day && day > today);
    if (cadence?.days && !quiet) {
      const seen = lastSeen[friendId];
      // No history is unknown, not neglect: no nudge until there is a first time together.
      if (seen) {
        const days = Math.floor((now.getTime() - Date.parse(seen)) / DAY_MS);
        if (days >= cadence.days) {
          items.push({
            kind: "reconnect",
            friendId,
            name,
            sortKey: 30 + Math.max(0, cadence.days * 2 - days) / cadence.days,
            title: `Catch up with ${name}?`,
            why: `You asked for a reminder ${cadence.label.toLowerCase()}. Last time together: ${days} days ago.`,
          });
        }
      }
    }
  }
  for (const item of upkeep.followUps) {
    const name = names.get(item.friendId);
    if (!name || item.done) continue;
    if (item.due && item.due > today) continue;
    const late = item.due ? dayNumber(today) - dayNumber(item.due) : 0;
    items.push({
      kind: "follow-up",
      friendId: item.friendId,
      followUpId: item.id,
      name,
      sortKey: 10 - Math.min(late, 9),
      title: item.text,
      why: item.due ? `A follow-up you set for ${name}${late ? `, ${late} ${late === 1 ? "day" : "days"} ago` : ", due today"}.` : `A follow-up you set for ${name}.`,
    });
  }
  return items.sort((a, b) => a.sortKey - b.sortKey || a.name.localeCompare(b.name)).slice(0, limit).map(({ sortKey, ...item }) => item);
}

/**
 * Two copies of your upkeep (this device and your account): the newer entry
 * wins per friend and per follow-up, and a deletion wins over older edits.
 */
export function mergeUpkeep(local, remote) {
  const a = normalizeUpkeep(local);
  const b = normalizeUpkeep(remote);
  const people = { ...a.people };
  for (const [id, person] of Object.entries(b.people)) {
    if (!people[id] || Date.parse(person.updatedAt) > Date.parse(people[id].updatedAt)) people[id] = person;
  }
  const followUps = new Map(a.followUps.map((item) => [item.id, item]));
  for (const item of b.followUps) {
    const mine = followUps.get(item.id);
    if (!mine || Date.parse(item.updatedAt) > Date.parse(mine.updatedAt)) followUps.set(item.id, item);
  }
  const removed = { ...a.removed };
  for (const [key, at] of Object.entries(b.removed)) if (!removed[key] || Date.parse(at) > Date.parse(removed[key])) removed[key] = at;
  // A deletion wins over anything older on either side; a newer edit brings it back.
  for (const [id, person] of Object.entries(people)) if (removed[`p:${id}`] && Date.parse(removed[`p:${id}`]) >= Date.parse(person.updatedAt)) delete people[id];
  for (const [id, item] of followUps) if (removed[`f:${id}`] && Date.parse(removed[`f:${id}`]) >= Date.parse(item.updatedAt)) followUps.delete(id);
  const newer = Date.parse(b.updatedAt) > Date.parse(a.updatedAt) ? b : a;
  return normalizeUpkeep({ people, followUps: [...followUps.values()], removed, leapDay: newer.leapDay, updatedAt: newer.updatedAt });
}

/** The last time together per friend, from hangout entries { at, end, with: [friendIds] }. */
export function lastTogetherByFriend(entries, now = new Date()) {
  const last = {};
  for (const entry of entries || []) {
    if (!entry || Date.parse(entry.end || entry.at) > now.getTime()) continue;
    for (const id of entry.with || []) {
      if (!last[id] || Date.parse(entry.at) > Date.parse(last[id])) last[id] = new Date(entry.at).toISOString();
    }
  }
  return last;
}

/** Your upkeep in your own row (friend_upkeep), so it follows you between devices. */
export function createUpkeepStore(client) {
  const table = "friend_upkeep";
  return {
    async load(userId) {
      const { data, error } = await client.from(table).select("upkeep, updated_at").eq("user_id", userId).maybeSingle();
      return { data, error };
    },
    async save(userId, upkeep) {
      return client.from(table).upsert({ user_id: userId, upkeep, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
    },
  };
}

/**
 * Saves your upkeep without sending back what you only read: the account's copy is merged in first (the newer copy of
 * each person and follow-up wins), and nothing is written when the account already has everything this device has.
 * Returns { error, upkeep, changed } where `upkeep` is the merged copy to keep on this device.
 */
export async function pushUpkeep(store, userId, local) {
  const { data, error } = await store.load(userId);
  if (error) return { error, upkeep: local, changed: false };
  const remote = data?.upkeep ?? null;
  const merged = mergeUpkeep(local, remote);
  const changed = JSON.stringify(merged) !== JSON.stringify(normalizeUpkeep(local));
  if (data && JSON.stringify(merged) === JSON.stringify(normalizeUpkeep(remote))) return { error: null, upkeep: merged, changed };
  const saved = await store.save(userId, merged);
  return { error: saved.error ?? null, upkeep: merged, changed };
}
