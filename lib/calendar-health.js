// Whether a person's saved calendars are still connecting. The owner's device
// writes the answer onto their row, so the group sees it too. While it says
// "not connected", the person is never counted as free: their days read as unknown.

export const NOT_CONNECTED = "not-connected";

const MAX_PROBLEM = 120;

function isFailing(source) {
  if (!source?.failedAt) return false;
  if (!source.syncedAt) return true;
  return new Date(source.failedAt).getTime() > new Date(source.syncedAt).getTime();
}

/**
 * The shared check for one person's saved calendars: null when every calendar
 * is fine (or there are none), otherwise the state, the last good check and
 * the first problem.
 */
export function calendarCheckFor(sources = [], deviceId = null) {
  const list = (sources || []).filter(Boolean);
  const failing = list.find(isFailing);
  if (!failing) return null;
  const checked = list
    .map((source) => source.syncedAt)
    .filter((value) => value && !Number.isNaN(new Date(value).getTime()))
    .sort()
    .at(-1) || null;
  return {
    state: NOT_CONNECTED,
    ...(checked ? { checkedAt: new Date(checked).toISOString() } : {}),
    problem: String(failing.problem || "").slice(0, MAX_PROBLEM),
    ...(deviceId ? { deviceId: String(deviceId).slice(0, 80) } : {}),
  };
}

/** Keeps only a valid check from stored data (used when a member row is read). */
export function normalizeCalendarCheck(raw) {
  if (raw?.state !== NOT_CONNECTED) return null;
  const checkedAt = raw.checkedAt && !Number.isNaN(new Date(raw.checkedAt).getTime()) ? new Date(raw.checkedAt).toISOString() : null;
  return {
    state: NOT_CONNECTED,
    ...(checkedAt ? { checkedAt } : {}),
    problem: String(raw.problem || "").slice(0, MAX_PROBLEM),
    ...(raw.deviceId ? { deviceId: String(raw.deviceId).slice(0, 80) } : {}),
  };
}

export function isNotConnected(member) {
  return member?.calendarCheck?.state === NOT_CONNECTED;
}

/** The line shown beside the person, e.g. "Calendar not connected, last checked Mon, Dec 21, 9:14 AM". */
export function calendarCheckLabel(check) {
  if (!check?.checkedAt) return "Not connected";
  return "Not connected";
}

export function calendarCheckDetail(check) {
  if (!check?.checkedAt) return "Calendar not connected, never checked";
  const when = new Date(check.checkedAt).toLocaleString("en-CA", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  return `Calendar not connected, last checked ${when}`;
}
