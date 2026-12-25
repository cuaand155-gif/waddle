// Reads a Constellations busy-time export (links/constellations-waddle.md, version 1).
// Waddle reads only; nothing is added until the user confirms the preview.
// Only busy blocks come in: no names, places, notes or boundaries.
// Dependency-free, so the browser and the tests use the same rules.

export const CONSTELLATIONS_APP = "constellations";
export const CONSTELLATIONS_VERSION = 1;
export const CONSTELLATIONS_MAX_BYTES = 200 * 1024;
export const IMPORT_LIMITS = Object.freeze({ people: 50, blocksPerPerson: 500, blockHours: 24 * 14 });

const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/;
// Date.parse rolls 2026-02-30 into March, so check the calendar day itself.
function realDay(text) {
  const [y, m, d] = text.slice(0, 10).split("-").map(Number);
  const day = new Date(Date.UTC(y, m - 1, d));
  return day.getUTCFullYear() === y && day.getUTCMonth() === m - 1 && day.getUTCDate() === d;
}

const fail = (reason) => ({ ok: false, error: reason });

export function readConstellationsExport(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return fail("not an object");
  if (value.app !== CONSTELLATIONS_APP) return fail("unknown app");
  if (value.version !== CONSTELLATIONS_VERSION) return fail("unknown version");
  if (typeof value.exportedAt !== "string" || !ISO.test(value.exportedAt) || !realDay(value.exportedAt) || Number.isNaN(Date.parse(value.exportedAt))) {
    return fail("exportedAt is not a time");
  }
  if (typeof value.timeZone !== "string" || !value.timeZone.trim() || value.timeZone.length > 64) return fail("timeZone missing");
  if (!Array.isArray(value.people)) return fail("people must be a list");
  if (value.people.length > IMPORT_LIMITS.people) return fail(`more than ${IMPORT_LIMITS.people} people`);

  const people = [];
  const seen = new Set();
  for (const person of value.people) {
    if (!person || typeof person !== "object" || typeof person.ref !== "string" || !person.ref.trim() || person.ref.length > 120) {
      return fail("a person has no usable ref");
    }
    if (seen.has(person.ref)) return fail("a ref appears twice");
    seen.add(person.ref);
    if (!Array.isArray(person.busy)) return fail("busy must be a list");
    if (person.busy.length > IMPORT_LIMITS.blocksPerPerson) return fail(`more than ${IMPORT_LIMITS.blocksPerPerson} blocks for one person`);
    const busy = [];
    for (const block of person.busy) {
      const checked = checkBlock(block);
      if (!checked.ok) return fail(checked.error);
      busy.push(checked.block);
    }
    people.push({ ref: person.ref.trim(), busy: busy.sort((a, b) => a.start.localeCompare(b.start)) });
  }
  return { ok: true, export: { timeZone: value.timeZone.trim(), exportedAt: value.exportedAt, people } };
}

function checkBlock(block) {
  if (!block || typeof block !== "object") return fail("a busy block is not an object");
  if (typeof block.start !== "string" || typeof block.end !== "string" || !ISO.test(block.start) || !ISO.test(block.end) || !realDay(block.start) || !realDay(block.end)) {
    return fail("a busy block has no valid start and end");
  }
  const start = Date.parse(block.start);
  const end = Date.parse(block.end);
  if (Number.isNaN(start) || Number.isNaN(end)) return fail("a busy block has no valid start and end");
  if (end <= start) return fail("a busy block ends before it starts");
  if (end - start > IMPORT_LIMITS.blockHours * 3600_000) return fail("a busy block is longer than two weeks");
  return { ok: true, block: { start: block.start, end: block.end } };
}

// What the preview shows before anything is added: counts only, no ref values beyond what the user gave.
export function previewConstellationsImport(parsed) {
  const blocks = parsed.export.people.reduce((sum, person) => sum + person.busy.length, 0);
  return { people: parsed.export.people.length, blocks, timeZone: parsed.export.timeZone, exportedAt: parsed.export.exportedAt };
}

export function readConstellationsText(text) {
  if (typeof text !== "string") return fail("not text");
  if (new TextEncoder().encode(text).length > CONSTELLATIONS_MAX_BYTES) return fail("too large");
  let value;
  try {
    value = JSON.parse(text);
  } catch {
    return fail("not JSON");
  }
  return readConstellationsExport(value);
}
