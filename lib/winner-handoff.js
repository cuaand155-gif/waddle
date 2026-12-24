// Reads a "tablemate-winner" hand-off (links/tablemate-waddle.md, format version 1).
// Tablemate sends the group's pick; Waddle checks it here and keeps only the known fields.
// Nothing is added to a plan by this file: the plan's owner must accept the place first.
// Dependency-free, so the browser and the tests use the same rules.

export const WINNER_FORMAT = "tablemate-winner";
export const WINNER_VERSION = 1;
export const WINNER_MAX_BYTES = 4096;
const PLACE_ID_MAX = 200;
const PLACE_NAME_MAX = 120;

// Control characters (including newlines and tabs) never belong in a place name.
const CONTROL = /[\u0000-\u001f\u007f]/g;

const isCount = (value) => Number.isInteger(value) && value >= 0;

export function readWinnerHandoff(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return fail("not an object");
  if (value.format !== WINNER_FORMAT) return fail("unknown format");
  if (value.v !== WINNER_VERSION) return fail("unknown version");

  if (typeof value.placeId !== "string" || !value.placeId.trim() || value.placeId.length > PLACE_ID_MAX) {
    return fail("place id missing or too long");
  }
  if (typeof value.placeName !== "string") return fail("place name missing");
  const placeName = value.placeName.replace(CONTROL, "").trim();
  if (!placeName) return fail("place name empty");
  if (placeName.length > PLACE_NAME_MAX) return fail("place name too long");

  if (value.decidedBy !== "owner" && value.decidedBy !== "votes") return fail("decidedBy must be owner or votes");
  if (!isCount(value.going)) return fail("going must be a whole number, 0 or more");
  if (!isCount(value.yes)) return fail("yes must be a whole number, 0 or more");
  if (value.yes > value.going) return fail("yes is more than going");

  return {
    ok: true,
    handoff: {
      placeId: value.placeId.trim(),
      placeName,
      decidedBy: value.decidedBy,
      yes: value.yes,
      going: value.going,
    },
  };
}

// The text as pasted or sent: size-limited, then parsed, then checked the same way.
export function readWinnerHandoffText(text) {
  if (typeof text !== "string") return fail("not text");
  if (new TextEncoder().encode(text).length > WINNER_MAX_BYTES) return fail("too large");
  let value;
  try {
    value = JSON.parse(text);
  } catch {
    return fail("not JSON");
  }
  return readWinnerHandoff(value);
}

function fail(reason) {
  return { ok: false, error: reason };
}
