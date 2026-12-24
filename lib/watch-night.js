// Reads a Closing Credits "matinee.watch-night" file (links/closing-credits-waddle.md, version 1).
// One planned night: a date, a time and film ideas with vote counts. Nothing is sent or added here;
// the person sees the preview first and says yes before anything joins a plan.
// Dependency-free, so the browser and the tests use the same rules.

export const WATCH_NIGHT_FORMAT = "matinee.watch-night";
export const WATCH_NIGHT_VERSION = 1;
export const WATCH_NIGHT_MAX_BYTES = 16 * 1024;
export const WATCH_NIGHT_MAX_FILMS = 12;
const NAME_MAX = 120;
const CONTROL = /[\u0000-\u001f\u007f]/g;

const fail = (reason) => ({ ok: false, error: reason });

function realDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

const realTime = (value) => typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);

/** Checks a parsed file. Returns { ok, night } or { ok: false, error }. Unknown fields are dropped. */
export function readWatchNight(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return fail("not an object");
  if (value.format !== WATCH_NIGHT_FORMAT) return fail("this is not a Closing Credits night file");
  if (value.version !== WATCH_NIGHT_VERSION) return fail("unknown file version");
  if (!value.screening || typeof value.screening !== "object") return fail("no screening in the file");
  const { date, time } = value.screening;
  if (!realDate(date)) return fail("the date is not a real date");
  if (!realTime(time)) return fail("the time must look like 19:30");
  if (!Array.isArray(value.ideas)) return fail("no film list");
  if (value.ideas.length > WATCH_NIGHT_MAX_FILMS) return fail(`at most ${WATCH_NIGHT_MAX_FILMS} films`);

  const ideas = [];
  for (const raw of value.ideas) {
    const name = typeof raw?.name === "string" ? raw.name.replace(CONTROL, "").trim() : "";
    if (!name || name.length > NAME_MAX) return fail("each film needs a name of up to 120 characters");
    const year = raw.year == null ? null : raw.year;
    if (year !== null && !(Number.isInteger(year) && year >= 1888 && year <= 2100)) return fail(`year for ${name} is not valid`);
    const votes = raw.votes ?? 0;
    if (!Number.isInteger(votes) || votes < 0) return fail(`votes for ${name} must be a whole number`);
    ideas.push({ name, year, votes });
  }
  return { ok: true, night: { date, time, ideas } };
}

/** The text as read from the file: size-limited, parsed, then checked the same way. */
export function readWatchNightText(text) {
  if (typeof text !== "string") return fail("not text");
  if (new TextEncoder().encode(text).length > WATCH_NIGHT_MAX_BYTES) return fail("the file is too large");
  let value;
  try {
    value = JSON.parse(text);
  } catch {
    return fail("this file is not JSON");
  }
  return readWatchNight(value);
}

/** The lines the preview shows before anything is added. */
export function watchNightPreview(night) {
  return [`Screening: ${night.date} at ${night.time}`, ...night.ideas.map((idea) => `${idea.name}${idea.year ? ` (${idea.year})` : ""}: ${idea.votes} ${idea.votes === 1 ? "vote" : "votes"}`)];
}
