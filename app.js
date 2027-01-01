import {
  busyBlocksFor,
  AVATAR_PALETTES,
  IDEA_STYLES,
  addDays,
  buildSlots,
  buildWeek,
  classifySlot,
  createDemoState,
  createId,
  describeWindow,
  findOpenWindows,
  formatClock,
  formatDayStamp,
  formatHour,
  formatRelative,
  formatWeekLabel,
  formatWindow,
  freeTogether,
  hasVoted,
  initialsFor,
  isSharingOn,
  LIMITS,
  materializeWeek,
  normalizeWorkspaceState,
  rankIdeas,
  replaceBusyRange,
  slotRange,
  slugify,
  startOfWeek,
  stateTooLarge,
  timeZoneLabel,
  timeZoneOffsetLabel,
  voteCount,
  whoIsFree,
  widenCoverage,
} from "./lib/planner.js";
import { singleFlight } from "./lib/single-flight.js";
import { applyMembership, findMemberForParty, linkMemberToParty, normalizeEmail, planManualClaim, resolveMembership } from "./lib/membership.js";
import { INVITE_MESSAGES, INVITE_PARAM, PENDING_INVITE_KEY, codeFromInput, createFriendInvite, inviteLinkFrom, redeemFriendInvite } from "./lib/invites.js";
import { createFriendStore, describeParty, partitionRequests, profileIdsFor, recipientFor, rejectionFor } from "./lib/friends.js";
import { BLOCK_PRESETS, DAY_NAMES, addRule, blockedBlocksOn, blockedEvents, describeRule, removeRule, rulesForGroup } from "./lib/blocked.js";
import { formatPhone, normalizePhone } from "./lib/phone.js";
import { HOURS_LIMIT_STORAGE, cleanHoursLimit, cutWindows, hoursLimitBusy } from "./lib/hours-limit.js";
import { completedTogether, mergeMemberRsvp, recordHangouts } from "./lib/hangout-history.js";
import { buildPlanIcs, googleCalendarUrl, planUid } from "./lib/calendar-export.js";
import { forgetGroup, isPairSlug, mergeGroups, newGroupSlug, pairSlug, rememberGroup, renameGroup } from "./lib/groups.js";
import { dueForSync, sameBusy } from "./lib/sync.js";
import { calendarCheckFor, calendarCheckLabel, calendarCheckDetail, isNotConnected } from "./lib/calendar-health.js";
import { IDEA_PHOTO_HEIGHT, IDEA_PHOTO_MAX_LENGTH, IDEA_PHOTO_WIDTH, coverCrop, isSafeImageDataUrl, squareCrop } from "./lib/avatar.js";
import { PALETTES, normalizePalette } from "./lib/palettes.js";
import {
  GROUP_LEVELS,
  LEVELS,
  LEVEL_LABELS,
  cleanSharedEvents,
  createShareStore,
  dedupeEvents,
  eventsForLevel,
  eventsOnDay,
  isPicked,
  levelForFriend,
  normalizeSharing,
  showsTitle,
  togglePicked,
  GRANT_LENGTHS,
  activeGrant,
  baseLevelForFriend,
  clearGrant,
  createSharingSettingsStore,
  friendStatus,
  grantEnd,
  isHidden,
  mergeSharing,
  pushSharing,
  resolveHidden,
  setGrant,
  toggleHidden,
  withoutHidden,
} from "./lib/sharing.js";
import { FREE_LENGTHS, createPresenceStore, freeUntil } from "./lib/presence.js";
import { DEMO_SLUG, checklistSteps, placeholderName, showChecklist } from "./lib/checklist.js";
import { APPEARANCES, THEME_COLORS, normalizeAppearance, resolveTheme } from "./lib/appearance.js";
import { STYLES, normalizeStyle, themeForStyle, styleThemeColor } from "./lib/styles.js";
import { CADENCES as UPKEEP_CADENCES, UPKEEP_STORAGE, addFollowUp, createUpkeepStore, forgetPerson, lastTogetherByFriend, localDay, mergeUpkeep, normalizeUpkeep, pushUpkeep, removeFollowUp, setFollowUpDone, updatePerson, upkeepSuggestions } from "./lib/upkeep.js";
import { billScreenModel, equalBill, normalizeBill } from "./lib/split.js";
import { linkSomedayPlan, planFromSomeday } from "./lib/someday-plan.js";
import { BUCKET_KINDS, addSomeday, addSomedayEvidence, archiveSomeday, decideSomedayProposal, markSomedayDone, normalizeSomeday, proposeSomedayChange, rankSomeday, reopenSomeday, setSomedayOrganizer, toggleSomedayVote } from "./lib/someday.js";
import { flagOn } from "./lib/flags.js";
import { addFoodPicks, foodBlendId, groupPickCall, groupShortlistCall, linkedPlacesCall, foodPicksFromRows, foodPicksFromShortlist, setFoodBlend } from "./lib/food.js";
import { readWatchNightText, watchNightPreview } from "./lib/watch-night.js";
import { planFromWatchNight } from "./lib/watch-night-plan.js";
import { readConstellationsText, previewConstellationsImport } from "./lib/constellations-import.js";
import { PLACE_LIMITS, addPlace, combinedPick, normalizeDecideBy, pickPlace, placeId, removePlace, suggestBestPlace, togglePlaceVote } from "./lib/places.js";
import { readWinnerHandoffText } from "./lib/winner-handoff.js";
import { acceptWinner, winnerCardText } from "./lib/winner-accept.js";
import { initBookingOwner } from "./booking-owner.js";
import { installMode, isIos, isStandalone, registerServiceWorker } from "./lib/pwa.js";
import { MEMORY_TEXT, addMemoryTo, mergeStamps, memoriesFor, removeOwnMemory } from "./lib/together.js";
import { CADENCES, COMMENT_LIMITS, REPEATS, addComment, cadenceLabel, applyRsvp, findPlan, nextOccurrence, orderPlans, removeComment, repeatLabel, rsvpAnswers, rsvpNotes, rsvpSummary, suggestBestTime, toggleTimeVote } from "./lib/hangout.js";
import { normalizeQuorum, quorumStatus, quorumText } from "./lib/quorum.js";
import { guestUpdateFrom, isInviteCode, newGuestToken } from "./lib/guests.js";
import { membersWithoutVote, nextNudgeAt, notificationsFor, unseenCount } from "./lib/notifications.js";
import { pushSupport, urlBase64ToUint8Array } from "./lib/push.js";
import { provide, publish } from "./lib/store.js";

// Shared links look like /g/<group>?i=<code> (the group) or /p/<group>?i=<code>
// (its plan), so chat apps can show a preview (api/page.js). Once open, the
// app moves to its usual address: /?w=<group>&i=<code>.
{
  const pretty = /^\/([gp])\/([a-z0-9-]{1,64})\/?$/.exec(window.location.pathname);
  if (pretty) {
    const params = new URLSearchParams(window.location.search);
    params.set("w", pretty[2]);
    // A plan link names which plan (?plan=<id>); the app shows it from #plan=<id>.
    const plan = /^[A-Za-z0-9_-]{1,40}$/.test(params.get("plan") || "") ? params.get("plan") : "";
    const order = new URLSearchParams([["w", pretty[2]], ...[...params].filter(([key]) => key !== "w" && key !== "plan")]);
    window.history.replaceState(null, "", `/?${order}${pretty[1] === "p" ? (plan ? `#plan=${plan}` : "#plan") : window.location.hash}`);
  }
}

// Browser-safe credentials: the publishable (anon) key is designed to ship in
// client code. Row level security in supabase/schema.sql is what protects data.
const AUTH_CONFIG = {
  provider: "supabase",
  configured: true,
  phoneSignInEnabled: false, // Enable only after SMS delivery is configured and tested.
  supabaseUrl: "https://xgsskeblzggrhxumiwdl.supabase.co",
  supabaseAnonKey: "sb_publishable_zo4Vdwq349r56YVFls5LRw_ff1Mx9G_",
  redirectUrl: window.location.origin + window.location.pathname,
};

const GOOGLE_SCOPE = "https://www.googleapis.com/auth/calendar.readonly";
const SYNC_WEEKS = 4;
const STORAGE = {
  // Keys keep the app's old name so data saved before the rename still loads.
  cache: (slug) => `gatherly-workspace:${slug}`,
  member: "gatherly-member-id",
  profile: "gatherly-profile",
  sources: "gatherly-calendar-sources",
  googleHealth: "gatherly-google-health",
  seen: (slug) => `gatherly-activity-seen:${slug}`,
  googleToken: "gatherly-google-token",
  groups: "gatherly-groups",
  added: "gatherly-calendar-added",
  pendingName: (slug) => `gatherly-new-group:${slug}`,
  palette: "gatherly-palette",
  style: "waddle-style",
  myEvents: "gatherly-my-events",
  sharing: "gatherly-sharing",
  published: "gatherly-published-shares",
  checklistDismissed: (slug) => `gatherly-checklist-dismissed:${slug}`,
  appearance: "gatherly-appearance",
  mineDetails: "gatherly-mine-details",
  // A guest's pass for one group: { invite, token } (see lib/guests.js).
  guest: (slug) => `gatherly-guest:${slug}`,
  // Bell items (lib/notifications.js) already seen on this device, per group.
  noticesSeen: (slug) => `gatherly-notices-seen:${slug}`,
};

const supabaseClient = AUTH_CONFIG.configured && window.supabase
  ? window.supabase.createClient(AUTH_CONFIG.supabaseUrl, AUTH_CONFIG.supabaseAnonKey)
  : null;

const $ = (id) => document.getElementById(id);
const svgIcon = (name) => `<svg class="icon" aria-hidden="true"><use href="#i-${name}"/></svg>`;

/* ------------------------------------------------------------- storage */

function readJson(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* Private browsing or a full quota: the app still works for this session. */
  }
}

/* --------------------------------------------------------------- state */

const slug = slugify(new URLSearchParams(window.location.search).get("w") || "weekend-crew");

const session = {
  slug,
  state: normalizeWorkspaceState(readJson(STORAGE.cache(slug), null) || createDemoState()),
  rev: null,
  persisted: false,
  offline: true,
  // Set when this browser is in the group as a guest: { memberId }.
  guest: null,
  // Which card covers the planner when it can't open: "signin", "join", "revoked" or "locked".
  gate: "signin",
  gateNote: "",
  // A signed-in visitor who isn't in the group yet may join as themselves (the server's offer).
  memberOffer: false,
  // They chose "Join as a guest instead" on that step.
  guestChoice: false,
};

/* Guest passes: the invite code from the link, and this browser's own random token. */

function guestPass() {
  const pass = readJson(STORAGE.guest(slug), null);
  return pass && isInviteCode(pass.invite) ? pass : null;
}

function saveGuestPass(pass) {
  if (pass) writeJson(STORAGE.guest(slug), pass);
  else window.localStorage.removeItem(STORAGE.guest(slug));
}

{
  // A friend invite (?fi=) is kept for after sign-in, then removed from the address bar.
  const inviteFromUrl = codeFromInput(new URLSearchParams(window.location.search).get(INVITE_PARAM));
  if (inviteFromUrl) {
    sessionStorage.setItem(PENDING_INVITE_KEY, inviteFromUrl);
    const url = new URL(window.location.href);
    url.searchParams.delete(INVITE_PARAM);
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
  }
}

{
  // An invite link carries ?i=<code>; keep it so a reload (or the plain group link) still works.
  const fromLink = new URLSearchParams(window.location.search).get("i");
  if (isInviteCode(fromLink)) {
    const pass = guestPass();
    if (pass?.invite !== fromLink) saveGuestPass({ ...(pass || {}), invite: fromLink });
  }
}

const ui = {
  weekOffset: 0,
  view: "group",
  selectedWindow: null,
  selectedSlot: null,
  dayIndex: null,
  paint: null,
  editingIdeaId: null,
  saving: false,
  user: null,
  myWeekOffset: 0,
  groupCalOffset: 0,
  previewAs: "me",
  friendCalendar: null,
  workspaceLoaded: false,
  // The plan on screen (a group can have several), and the one the plan form is editing.
  planId: /^#plan=([A-Za-z0-9_-]{1,40})$/.exec(window.location.hash)?.[1] || null,
  editingPlanId: null,
};

/** The plan on screen: the one picked in the plan list, else the next one coming up. */
function currentPlan(state = session.state) {
  return findPlan(state?.plans, ui.planId);
}

/** The plan with this id inside a copy being saved, or null if it's gone. */
function planIn(draft, id) {
  return (draft?.plans || []).find((plan) => plan.id === id) || null;
}

let profile = {
  name: "",
  photo: "",
  shareSchedule: true,
  ...readJson(STORAGE.profile, {}),
};

let memberId = window.localStorage.getItem(STORAGE.member) || createId("member");
window.localStorage.setItem(STORAGE.member, memberId);

let calendarSources = readJson(STORAGE.sources, []);

// Your imported events with their names, per calendar. This never leaves the
// browser; groups and friends get filtered copies (see lib/sharing.js).
let myEvents = readJson(STORAGE.myEvents, {});
let sharing = normalizeSharing(readJson(STORAGE.sharing, null));

const friendStore = supabaseClient ? createFriendStore(supabaseClient) : null;
const friends = { rows: [], profiles: {}, loaded: false, busy: false };
const shareStore = supabaseClient ? createShareStore(supabaseClient) : null;
const sharingSettingsStore = supabaseClient ? createSharingSettingsStore(supabaseClient) : null;
// Friendship upkeep: private to you (see "Friendship upkeep" below).
const upkeepStore = supabaseClient ? createUpkeepStore(supabaseClient) : null;
let upkeep = normalizeUpkeep(readJson(UPKEEP_STORAGE, null));
let upkeepUploadTimer = null;

const presenceStore = supabaseClient ? createPresenceStore(supabaseClient) : null;
// Title keys of your private events, found by hashing (see lib/sharing.js).
let hiddenKeys = new Set();
// Friends at a glance: their "free now" and what their shared calendar says.
const glance = { presence: new Map(), shares: new Map() };
// Server-side Google syncing (api/google.js): available here? consent stored?
const googleServer = { configured: false, connected: false, known: false, handedOver: null };

let demoNoticeShown = false;
const noteDemoMode = () => {
  if (demoNoticeShown) return;
  demoNoticeShown = true;
  showToast(session.offline
    ? "Working offline, changes stay on this device."
    : slug === DEMO_SLUG
      ? "This is the demo group: changes stay on this device. Make your own group to share it."
      : "Demo mode: add the database keys to share this workspace.");
};

const toastElement = $("toast");
// A tap closes the message at once (it also closes itself after a few seconds).
toastElement.addEventListener("click", () => {
  window.clearTimeout(showToast.timer);
  toastElement.classList.remove("show");
  document.documentElement.classList.remove("strip-on");
});
const showToast = (message, { near = null } = {}) => {
  // Two places, chosen per message so nothing is covered and the scroll position never changes:
  // 1. A result of something the person just pressed (or a named card) shows as one line just above that card.
  // 2. Anything else shows as a slim strip fixed under the top of the window, with the page pushed down while it shows.
  document.querySelectorAll(".inline-note").forEach((note) => note.remove());
  toastElement.textContent = message; // kept on the hidden line too, so the message can be read whichever place shows it
  const pressed = document.activeElement?.closest?.("button, a, input, select, textarea");
  const host = near ? (typeof near === "string" ? document.querySelector(near) : near)
    : pressed && pressed.closest(".content-wrap, dialog[open]") && !pressed.closest(".topbar, .sidebar")
      ? pressed.parentElement
      : null;
  if (host) {
    // A result in its card takes over from any strip that is still showing.
    window.clearTimeout(showToast.timer);
    toastElement.classList.remove("show");
    document.documentElement.classList.remove("strip-on");
    const note = document.createElement("p");
    note.className = "inline-note";
    note.setAttribute("role", "status");
    note.setAttribute("aria-live", "polite");
    note.textContent = message;
    note.addEventListener("click", () => note.remove());
    if (near) host.before(note); // a named card: the line sits just above it, clear of its badges and grid
    else host.after(note);
    window.setTimeout(() => note.remove(), 3200);
    return;
  }
  toastElement.classList.add("show");
  document.documentElement.classList.add("strip-on");
  document.documentElement.style.setProperty("--strip-h", `${toastElement.offsetHeight}px`);
  window.clearTimeout(showToast.timer);
  showToast.timer = window.setTimeout(() => {
    toastElement.classList.remove("show");
    document.documentElement.classList.remove("strip-on");
  }, 3200);
};
window.showWaddleToast = showToast; // used by the browser tests to show a message without a press


/* ------------------------------------------------------ week + helpers */

const settings = () => session.state.settings;

function currentWeek() {
  const base = startOfWeek(addDays(new Date(), ui.weekOffset * 7), settings().weekStartsOn);
  return buildWeek(base, { today: new Date() });
}

const currentSlots = () => buildSlots({ dayStart: settings().dayStart, dayEnd: settings().dayEnd });

const me = () => session.state.members.find((member) => member.id === memberId) || null;

const displayName = () => profile.name || ui.user?.user_metadata?.full_name || ui.user?.user_metadata?.name || "You";

/* Phones show one day at a time instead of a sideways-scrolling week. */
const phoneQuery = window.matchMedia("(max-width: 620px)");

function dayIndexFor(week) {
  if (ui.dayIndex !== null) return Math.min(Math.max(ui.dayIndex, 0), week.length - 1);
  const today = week.findIndex((day) => day.isToday);
  return today >= 0 ? today : 0;
}

function visibleDays(week) {
  return phoneQuery.matches ? [week[dayIndexFor(week)]] : week;
}

function upcomingWindows(week = currentWeek()) {
  const now = Date.now();
  return windowsForWeek(week).filter((window) => window.end.getTime() > now);
}

function chosenWindow(week) {
  const windows = windowsForWeek(week);
  return ui.selectedWindow ? windows.find((window) => window.start.getTime() === ui.selectedWindow) || windows[0] : windows[0];
}

function windowsForWeek(week = currentWeek()) {
  const minHours = settings().minWindowHours;
  const windows = findOpenWindows(session.state.members, week, currentSlots(), { minHours });
  const limit = hoursLimitFor(groupLimitKey());
  if (!limit || !week.length) return windows;
  // "Not before" / "Not after" on this group's screen cuts those hours out of its free times.
  return cutWindows(windows, hoursLimitBusy(limit, week[0].date, addDays(week[week.length - 1].date, 1)), { minHours });
}

/* ---------------------------------------- not before / not after (this screen) */

function groupLimitKey() {
  return `g:${session.slug}`;
}

function friendLimitKey(id) {
  return `f:${id}`;
}

function readHoursLimits() {
  const map = readJson(HOURS_LIMIT_STORAGE, {});
  return map && typeof map === "object" ? map : {};
}

function hoursLimitFor(key) {
  return cleanHoursLimit(readHoursLimits()[key]);
}

function saveHoursLimit(key, limit) {
  const map = readHoursLimits();
  const clean = cleanHoursLimit(limit);
  if (clean) map[key] = clean;
  else delete map[key];
  writeJson(HOURS_LIMIT_STORAGE, map);
}

function hourLabel(hour) {
  if (hour === 0) return "12 AM";
  if (hour < 12) return `${hour} AM`;
  return hour === 12 ? "12 PM" : `${hour - 12} PM`;
}

/** Which pickers the person has open, so a change doesn't fold them shut again. */
const hoursLimitOpen = new Set();
document.addEventListener(
  "toggle",
  (event) => {
    const row = event.target;
    if (!row.matches?.("details[data-hours-key]")) return;
    if (row.open) hoursLimitOpen.add(row.dataset.hoursKey);
    else hoursLimitOpen.delete(row.dataset.hoursKey);
  },
  true
);

/** What the closed row says: "Hide hours", or what is hidden right now. */
function hoursLimitSummary(limit) {
  const clean = cleanHoursLimit(limit);
  if (!clean) return "Hide hours";
  const parts = [];
  if (clean.before) parts.push(`before ${hourLabel(Number(clean.before.slice(0, 2)))}`);
  if (clean.after) parts.push(`after ${hourLabel(Number(clean.after.slice(0, 2)))}`);
  return `Hiding ${parts.join(" and ")}`;
}

/** The "Not before" / "Not after" pickers. They only change what this one screen counts as free. */
function hoursLimitControl(key) {
  const limit = hoursLimitFor(key) || {};
  const option = (hour, chosen) => {
    const value = `${String(hour).padStart(2, "0")}:00`;
    return `<option value="${value}"${chosen === value ? " selected" : ""}>${hourLabel(hour)}</option>`;
  };
  const before = Array.from({ length: 12 }, (_, index) => index + 1);
  const after = Array.from({ length: 12 }, (_, index) => index + 12);
  return `<details class="hours-limit" data-hours-key="${escapeHtml(key)}"${hoursLimitOpen.has(key) ? " open" : ""}>
    <summary><span>${escapeHtml(hoursLimitSummary(limit))}</span><span class="hours-limit-chevron" aria-hidden="true">&#9662;</span></summary>
    <div class="hours-limit-body">
      <div class="hours-limit-fields">
        <label class="hours-limit-field"><span>Not before</span><select class="text-input" data-hours-limit="before"><option value="">Off</option>${before.map((hour) => option(hour, limit.before)).join("")}</select></label>
        <label class="hours-limit-field"><span>Not after</span><select class="text-input" data-hours-limit="after"><option value="">Off</option>${after.map((hour) => option(hour, limit.after)).join("")}</select></label>
      </div>
      <p class="hours-limit-note">Only this screen, on this device. Your calendar and what others see don't change. For every screen, use Always busy in Settings.</p>
    </div>
  </details>`;
}

document.addEventListener("change", (event) => {
  const select = event.target.closest?.("[data-hours-limit]");
  const row = select?.closest("[data-hours-key]");
  if (!row) return;
  const key = row.dataset.hoursKey;
  saveHoursLimit(key, { ...(hoursLimitFor(key) || {}), [select.dataset.hoursLimit]: select.value || null });
  if (key.startsWith("g:")) render();
  else if (ui.friendCalendar) renderFriendCalendar();
});

/* ------------------------------------------------------------ persistence */

async function accessToken() {
  if (!supabaseClient) return null;
  const { data } = await supabaseClient.auth.getSession();
  return data.session?.access_token || null;
}

/** "book-club-7fq2x" reads as "Book club"; the random ending is only there to keep links unique. */
const friendlyGroupName = () => placeholderName(session.slug.replace(/-(?=[a-z0-9]*\d)[a-z0-9]{5}$/, ""));

/**
 * Shown instead of the planner when the group can't open yet: sign in, join
 * with just a name (an invite link), or the link was turned off.
 */
function renderSignInGate() {
  const gated = session.needsSignIn === true;
  $("signInGate").hidden = !gated;
  document.body.classList.toggle("gated", gated);
  if (!gated) return;
  const gate = session.gate || "signin";
  const joining = gate === "join";
  const who = memberName();
  // Signed in and not in the group: the first step is the choice (member or guest), never a silent guest join.
  const choosing = joining && session.memberOffer && Boolean(who) && !session.guestChoice;
  $("signInGate").dataset.gate = gate;
  $("memberJoin").hidden = !choosing;
  $("guestJoinForm").hidden = !joining || choosing;
  $("joinAsMember").textContent = `Join as ${who}`;
  $("gateSignIn").textContent = joining ? "Sign in to save and connect your calendar" : "Continue with Google";
  $("gateSignIn").classList.toggle("primary-button", !joining);
  $("gateSignIn").classList.toggle("outline-button", joining);
  $("gateEyebrow").textContent = gate === "revoked" ? "LINK TURNED OFF" : gate === "locked" ? "MEMBERS ONLY" : "YOU'RE INVITED";
  const name = session.joinName || friendlyGroupName();
  // Signed in but not a member of a locked group: signing in again won't help.
  const outsider = gate === "locked" && Boolean(ui.user);
  // Already signed in: a sign-in button would only repeat it.
  const signedIn = Boolean(joining && session.memberOffer && ui.user);
  $("gateSignIn").hidden = outsider || signedIn;
  $("gatePhone").hidden = !AUTH_CONFIG.phoneSignInEnabled || outsider || signedIn;
  $("gateTitle").textContent =
    outsider ? `${name} is only open to its members`
    : gate === "join" ? `Join ${name}`
      : gate === "revoked" ? "This invite link doesn't work any more"
        : gate === "locked" ? `${name} is for signed-in members`
          : `Sign in to join ${friendlyGroupName()}`;
  $("gateCopy").textContent =
    outsider ? "You're signed in, but you're not in this group. Ask someone in it to add you."
    : choosing ? "Join as yourself to be a member: your account is kept with your place in the group. Or join as a guest with just a name, which needs no account."
    : gate === "join" ? "Just add your name to mark when you're free, vote on a time and RSVP. No account needed."
      : gate === "revoked" ? "Ask whoever sent it for a new link. Already in the group? Sign in."
        : gate === "locked" ? "The group's owner only lets signed-in people in. Sign in with Google to join."
          : "Groups share when people are free, so only signed-in people can open them. It's free and takes one tap with Google.";
  $("gateNote").textContent = session.gateNote || (joining ? "Your name, times, votes and comments are visible to group members and anyone with this invite link. Guests cannot see calendar event details. Your guest data expires 90 days after you last join or make a change." : "");
  if (joining && !$("guestName").value) $("guestName").value = profile.name || "";
}

/** Headers that prove who is asking: an account, or a guest pass from an invite link. */
async function workspaceHeaders(token) {
  const pass = guestPass();
  return {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(pass ? { "X-Waddle-Invite": pass.invite, ...(pass.token ? { "X-Waddle-Guest": pass.token } : {}) } : {}),
  };
}

/** Puts a closed gate up: nothing about the group is shown or saved. */
function closeGate(gate, note = "") {
  session.needsSignIn = true;
  session.guest = null;
  if (gate !== "join") {
    session.memberOffer = false;
    session.guestChoice = false;
  }
  session.gate = gate;
  session.gateNote = note;
  renderChrome();
  renderSignInGate();
}

async function loadWorkspace() {
  const cached = readJson(STORAGE.cache(session.slug), null);
  try {
    const token = await accessToken();
    const pass = guestPass();
    const response = await fetch(`/api/workspace?slug=${encodeURIComponent(session.slug)}`, {
      headers: { Accept: "application/json", ...(await workspaceHeaders(token)) },
    });
    if (response.status === 401 || response.status === 403) {
      // Nothing about the group comes back, and nothing is saved until sign-in.
      window.localStorage.removeItem(STORAGE.cache(session.slug));
      session.state = normalizeWorkspaceState({});
      const answer = await response.json().catch(() => ({}));
      ui.workspaceLoaded = true;
      closeGate(answer.inviteRevoked ? "revoked" : answer.locked ? "locked" : "signin");
      return;
    }
    if (!response.ok) throw new Error(String(response.status));
    const payload = await response.json();
    if (payload.join) {
      // A working invite link: they can come in with just a name, or (signed in) as themselves.
      session.joinName = payload.join.name;
      session.memberOffer = payload.join.memberOffer === true;
      session.guestChoice = false;
      const removed = Boolean(pass?.token);
      if (removed) saveGuestPass({ invite: pass.invite });
      ui.workspaceLoaded = true;
      closeGate("join", removed ? "You're no longer in this group. You can join again with this link." : "");
      return;
    }
    session.needsSignIn = false;
    session.gate = "signin";
    session.guest = payload.guest ? { memberId: payload.guest.memberId, managerless: payload.managerless === true } : null;
    renderSignInGate();
    session.rev = payload.rev || null;
    session.persisted = payload.persisted === true;
    session.offline = false;
    if (session.persisted) {
      session.state = normalizeWorkspaceState(payload.state);
      writeJson(STORAGE.cache(session.slug), session.state);
    } else if (!cached) {
      // Nothing saved here yet, so start from the sample workspace.
      session.state = normalizeWorkspaceState(payload.state);
    }
    if (session.guest) rememberMemberId(session.guest.memberId);
  } catch {
    session.offline = true;
    session.persisted = false;
  }
  ui.workspaceLoaded = true;
  await ensureMembership();
  render();
  if (!session.persisted) noteDemoMode();
  if (/^#plan(=|$)/.test(window.location.hash) && currentPlan()) $("tentativePlanSection").scrollIntoView({ block: "start" });
}

/** Guests change the group through one server action, never by saving the whole thing. */
async function guestPost(body) {
  const pass = guestPass();
  if (!pass?.invite) return { response: null, payload: {} };
  try {
    const response = await fetch(`/api/workspace?slug=${encodeURIComponent(session.slug)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ ...body, invite: pass.invite, token: pass.token }),
    });
    return { response, payload: await response.json().catch(() => ({})) };
  } catch {
    return { response: null, payload: {} };
  }
}

/** Takes a guest answer that closes the door (link off, locked, removed). Returns true if it did. */
function guestLockedOut(response, payload) {
  if (!response || response.status !== 403) return false;
  if (payload.guestUnknown) {
    const pass = guestPass();
    saveGuestPass(pass ? { invite: pass.invite } : null);
    closeGate("join", "You're no longer in this group. You can join again with this link.");
    return true;
  }
  closeGate(payload.locked ? "locked" : "revoked");
  return true;
}

/** The name a signed-in visitor joins under: the one they set, else their account's name. */
function memberName() {
  const name = profile.name || ui.user?.user_metadata?.full_name || ui.user?.user_metadata?.name || "";
  return name.replace(/\s+/g, " ").trim().slice(0, 60);
}

/** A signed-in person joins as themselves: the server records their account id on the new row. */
async function joinAsMember() {
  const token = await accessToken();
  const name = memberName();
  if (!token || !name) {
    showToast("Sign in to join as yourself.");
    return;
  }
  const button = $("joinAsMember");
  button.disabled = true;
  try {
    const pass = guestPass();
    const response = await fetch(`/api/workspace?slug=${encodeURIComponent(session.slug)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ action: "member-join", name, invite: pass?.invite }),
    });
    const payload = await response.json().catch(() => ({}));
    if (response.status === 403 && (payload.locked || payload.inviteRevoked)) {
      closeGate(payload.locked ? "locked" : "revoked");
      return;
    }
    if (!response.ok || !payload.member?.id) {
      showToast(payload.error || "Couldn't join right now. Try again in a moment.");
      return;
    }
    // Now a member: the guest pass is no longer needed, and the account is the way in.
    saveGuestPass(null);
    session.needsSignIn = false;
    session.gate = "signin";
    session.gateNote = "";
    session.memberOffer = false;
    session.guestChoice = false;
    session.guest = null;
    session.state = normalizeWorkspaceState(payload.state);
    session.rev = payload.rev || null;
    session.persisted = true;
    session.offline = false;
    writeJson(STORAGE.cache(session.slug), session.state);
    renderSignInGate();
    rememberMemberId(payload.member.id);
    await ensureMembership();
    render();
    recordVisit();
    showToast(`You're in as ${name}.`);
  } catch {
    showToast("Couldn't join right now. Try again in a moment.");
  } finally {
    button.disabled = false;
  }
}

async function joinAsGuest(name) {
  const pass = guestPass();
  if (!pass) return;
  const token = pass.token || newGuestToken();
  saveGuestPass({ ...pass, token });
  const { response, payload } = await guestPost({ action: "guest-join", name, memberId });
  if (guestLockedOut(response, payload)) return;
  if (!response?.ok || !payload.guest) {
    showToast(payload.error || "Couldn't join right now. Try again in a moment.");
    return;
  }
  profile = { ...profile, name };
  writeJson(STORAGE.profile, profile);
  session.needsSignIn = false;
  session.gate = "signin";
  session.gateNote = "";
  session.guest = { memberId: payload.guest.memberId, managerless: payload.managerless === true };
  session.state = normalizeWorkspaceState(payload.state);
  session.rev = payload.rev || null;
  session.persisted = true;
  session.offline = false;
  writeJson(STORAGE.cache(session.slug), session.state);
  renderSignInGate();
  rememberMemberId(payload.guest.memberId);
  render();
  recordVisit();
  // The guest banner already says this, so no toast: it covered the plan card on load.
}

/**
 * A guest's edit: applied on screen at once, then sent as their own row and
 * votes (lib/guests.js guestUpdateFrom). The server keeps only those parts and
 * answers with the group as a guest may see it.
 */
async function guestSave(apply) {
  const before = session.state;
  const next = nextStateFrom(before, apply);
  if (!next) {
    showToast(TOO_LARGE_MESSAGE);
    return false;
  }
  session.state = next;
  ui.saving = true;
  render();
  const { response, payload } = await guestPost({ action: "guest-update", ...guestUpdateFrom(next, memberId, new Date(), before) });
  ui.saving = false;
  if (guestLockedOut(response, payload)) return false;
  if (!response?.ok) {
    session.state = before;
    render();
    showToast(payload.error || "Couldn't save that. Check your connection and try again.");
    return false;
  }
  session.state = normalizeWorkspaceState(payload.state);
  session.rev = payload.rev || null;
  writeJson(STORAGE.cache(session.slug), session.state);
  render();
  return true;
}

/** Owner actions on the invite link and guests. */
async function workspaceAction(body) {
  const token = await accessToken();
  try {
    const response = await fetch(`/api/workspace?slug=${encodeURIComponent(session.slug)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body),
    });
    const payload = await response.json().catch(() => ({}));
    if (response.ok && payload.state) {
      session.state = normalizeWorkspaceState(payload.state);
      session.rev = payload.rev || session.rev;
      writeJson(STORAGE.cache(session.slug), session.state);
      render();
    }
    return { ok: response.ok, payload };
  } catch {
    return { ok: false, payload: { error: "No connection to your group right now." } };
  }
}

/**
 * Applies a change, shows it immediately, then saves. `apply` runs again
 * against fresh server state if somebody else saved first, so a lost race
 * re-applies the same edit instead of clobbering their work.
 *
 * Calls are queued: without that, a second edit made while the first is still
 * in flight could be undone on screen when the first reply lands.
 */
let saveQueue = Promise.resolve();

function mutate(apply, options) {
  const next = saveQueue.then(() => applyAndSave(apply, options), () => applyAndSave(apply, options));
  saveQueue = next.catch(() => {});
  return next;
}

const TOO_LARGE_MESSAGE = "This group is out of room — remove a photo from another idea, then try again.";

/** The state after `apply`, or null when it would be too big to save. */
function nextStateFrom(base, apply, note) {
  const draft = structuredClone(base);
  apply(draft, base);
  if (note) draft.activity = [{ message: note, at: new Date().toISOString() }, ...(draft.activity || [])];
  let hangouts = base.hangouts;
  for (const id of new Set([...(base.plans || []), ...(draft.plans || [])].map((plan) => plan.id))) {
    hangouts = recordHangouts(hangouts, planIn(base, id), planIn(draft, id), base.members);
  }
  draft.hangouts = hangouts;
  const next = normalizeWorkspaceState(draft);
  return stateTooLarge(next) ? null : next;
}

async function applyAndSave(apply, { note } = {}) {
  // Behind the sign-in gate nothing is saved (background syncs included).
  if (session.needsSignIn) return false;
  if (session.guest) return guestSave(apply);
  let before = session.state;
  const next = nextStateFrom(before, apply, note);
  if (!next) {
    showToast(TOO_LARGE_MESSAGE);
    return false;
  }
  session.state = next;
  ui.saving = true;
  render();
  writeJson(STORAGE.cache(session.slug), session.state);

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const token = await accessToken();
    let response;
    try {
      response = await fetch(`/api/workspace?slug=${encodeURIComponent(session.slug)}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ state: session.state, rev: session.rev }),
      });
    } catch {
      ui.saving = false;
      session.offline = true;
      render();
      showToast("Saved on this device — no connection to your group right now.");
      return false;
    }

    const payload = await response.json().catch(() => ({}));

    if (response.ok || response.status === 201) {
      session.rev = payload.rev || null;
      session.persisted = payload.persisted === true;
      session.offline = false;
      ui.saving = false;
      if (session.persisted) {
        session.state = normalizeWorkspaceState(payload.state);
        writeJson(STORAGE.cache(session.slug), session.state);
      }
      render();
      if (!session.persisted) noteDemoMode();
      return session.persisted;
    }

    if (response.status === 409 && payload.state) {
      // Somebody else saved first: rebase this edit onto their version.
      const rebased = normalizeWorkspaceState(payload.state);
      session.rev = payload.rev || null;
      before = rebased;
      const retried = nextStateFrom(rebased, apply, note);
      if (retried) {
        session.state = retried;
        render();
        continue;
      }
      ui.saving = false;
      session.state = rebased;
      writeJson(STORAGE.cache(session.slug), session.state);
      render();
      showToast(TOO_LARGE_MESSAGE);
      return false;
    }

    ui.saving = false;
    if (response.status === 413) {
      // Too big for the server: undo the edit rather than keep a copy on this
      // device that can never be saved.
      session.state = before;
      writeJson(STORAGE.cache(session.slug), session.state);
      render();
      showToast(TOO_LARGE_MESSAGE);
      return false;
    }
    if (response.status === 401 && payload.signIn) {
      // Signed out elsewhere mid-edit: put the gate back up.
      session.needsSignIn = true;
      renderSignInGate();
      return false;
    }
    if (response.status === 403) {
      session.state = payload.state ? normalizeWorkspaceState(payload.state) : session.state;
      session.rev = payload.rev || session.rev;
      render();
      showToast(payload.error || "This workspace only accepts edits from signed-in members.");
      return false;
    }
    session.offline = true;
    render();
    showToast(payload.error || "Could not save to your group — kept on this device.");
    return false;
  }

  ui.saving = false;
  showToast("Your group is busy saving right now. Try that again in a moment.");
  return false;
}

/**
 * Makes sure exactly one member row represents the person at this browser.
 * The decision is recomputed inside the save so that a retry after somebody
 * else's edit still lands on the right row. See lib/membership.js.
 */
async function ensureMembership() {
  // A guest's row is made by the server when they join.
  if (session.guest || session.needsSignIn) return;
  const wantedName = profile.name || displayName();
  const plan = resolveMembership({ members: session.state.members, localMemberId: memberId, user: ui.user });
  const current = session.state.members.find((member) => member.id === plan.id);

  const settled =
    plan.action !== "create" &&
    !plan.absorb &&
    current &&
    current.name === wantedName &&
    current.sharesSchedule === profile.shareSchedule &&
    !current.pending &&
    (!ui.user || current.userId === ui.user.id);
  if (settled) {
    if (memberId !== current.id) rememberMemberId(current.id);
    return;
  }

  const joining = plan.action === "create";
  let resolvedId = memberId;
  await mutate(
    (draft) => {
      const fresh = resolveMembership({ members: draft.members, localMemberId: memberId, user: ui.user });
      resolvedId = applyMembership(draft, fresh, {
        user: ui.user,
        name: wantedName,
        sharesSchedule: profile.shareSchedule,
        palettes: AVATAR_PALETTES,
        createId: () => createId("member"),
      }) || memberId;
    },
    joining ? { note: `${wantedName} joined` } : undefined
  );
  rememberMemberId(resolvedId);
}

function rememberMemberId(id) {
  if (!id || id === memberId) return;
  memberId = id;
  window.localStorage.setItem(STORAGE.member, memberId);
  // Which row is "you" changes what the whole page shows, so redraw.
  render();
}

/** Lets somebody without an account say "that invite is me". */
async function claimInvite(targetId) {
  const plan = planManualClaim({ members: session.state.members, localMemberId: memberId, targetId });
  if (!plan) return;
  const name = profile.name || session.state.members.find((member) => member.id === targetId)?.name || displayName();
  let resolvedId = memberId;
  await mutate(
    (draft) => {
      const fresh = planManualClaim({ members: draft.members, localMemberId: memberId, targetId });
      if (!fresh) return;
      resolvedId = applyMembership(draft, fresh, {
        user: ui.user,
        name,
        sharesSchedule: profile.shareSchedule,
        palettes: AVATAR_PALETTES,
        createId: () => createId("member"),
      }) || memberId;
    },
    { note: `${name} joined` }
  );
  rememberMemberId(resolvedId);
  profile = { ...profile, name };
  writeJson(STORAGE.profile, profile);
  renderSavedPeople();
  showToast(`You're in as ${name}.`);
}

/* ------------------------------------------------------------ rendering */

function render() {
  renderChrome();
  renderStatus();
  renderPlan();
  renderGrid();
  renderPeople();
  renderIdeas();
  renderSomeday();
  renderMyCalendar();
  renderGroupCalendar();
  renderActivityBadge();
  renderChecklist();
  renderUpkeepToday();
}

/** "friends" (the usual group), "organization" (free/busy only, always) or "pair" (a 1-on-1). */
function groupKind() {
  return session.state.kind || "friends";
}

function renderChrome() {
  const guest = Boolean(session.guest);
  document.body.classList.toggle("guest-mode", guest);
  $("guestBanner").hidden = !guest;
  if (guest) $("guestBannerName").textContent = me()?.name || displayName();
  $("claimManagerButton").hidden = !(guest && session.guest.managerless && ui.user);
  $("workspaceName").textContent = session.state.name;
  document.title = `${session.state.name} — Waddle`;
  // A rename (here or by someone else) shows in Your groups straight away.
  if (ui.workspaceLoaded && !session.needsSignIn) {
    const listed = localGroups();
    const renamed = renameGroup(listed, session.slug, session.state.name);
    if (renamed !== listed) writeJson(STORAGE.groups, renamed);
  }
  $("todayStamp").textContent = formatDayStamp(new Date()).toUpperCase();
  $("syncState").textContent = ui.saving ? "SAVING" : session.persisted ? "LIVE" : session.offline ? "OFFLINE" : "DEMO";
  const liveDot = document.querySelector(".live-dot");
  liveDot?.classList.toggle("is-offline", !session.persisted && session.offline);
  liveDot?.classList.toggle("is-demo", !session.persisted && !session.offline);
  const kind = groupKind();
  $("privacyStatus").textContent = kind === "organization" ? "Free / busy only, always" : session.state.privacy === "details" ? "Event details shared" : "Busy / free only";
  $("groupKindLabel").textContent = kind === "organization" ? "Organization" : kind === "pair" ? "1-on-1" : "Group";
  $("inviteButton").lastChild.textContent = kind === "organization" ? " Invite people" : " Invite a friend";
  // Guests never get the invite link or its code, and a 1-on-1 space is locked to its two people.
  $("inviteButton").hidden = guest || kind === "pair";
  $("shareButton").hidden = guest;
  $("syncCalendarButton").hidden = guest;
  $("mineDetailsToggle").closest("label").hidden = guest;
  const detailsRadio = document.querySelector('input[name="privacy"][value="details"]');
  if (detailsRadio) {
    detailsRadio.disabled = kind === "organization";
    detailsRadio.closest(".privacy-option")?.classList.toggle("disabled", kind === "organization");
  }
  $("privacyOrgNote").hidden = kind !== "organization";
  $("profileName").textContent = displayName();
  $("profileSubtitle").textContent = profile.shareSchedule ? "Availability shared" : "Private schedule";

  const initials = initialsFor(displayName());
  for (const avatar of document.querySelectorAll(".profile-card .avatar, .account-avatar")) {
    avatar.textContent = profile.photo ? "" : initials;
    const photo = safeImageUrl(profile.photo);
    avatar.style.backgroundImage = photo ? `url("${photo}")` : "";
    avatar.style.backgroundSize = "cover";
    avatar.style.backgroundPosition = "center";
  }

  const radio = document.querySelector(`input[name="privacy"][value="${session.state.privacy}"]`);
  if (radio) {
    radio.checked = true;
    for (const option of document.querySelectorAll("#privacyDialog .privacy-option")) {
      option.classList.toggle("active", option.contains(radio));
    }
  }
  $("shareScheduleToggle").checked = profile.shareSchedule;
  $("profileShareSchedule").checked = profile.shareSchedule;
}

function renderStatus() {
  const week = currentWeek();
  const mine = me();
  const sharedDays = mine ? week.filter((day) => isSharingOn(mine, day.date)).length : 0;
  const hasAny = Boolean(mine && (mine.weekly.length || mine.busy.length));

  $("ownStatus").textContent = !mine
    ? "Joining…"
    : !profile.shareSchedule
      ? "Not shared"
      : hasAny
        ? sharedDays === week.length
          ? "Ready to share"
          : `${sharedDays} of ${week.length} days shared`
        : "Add your times";
  const icon = $("ownStatusIcon");
  const ready = Boolean(mine && profile.shareSchedule && hasAny);
  icon.innerHTML = svgIcon(ready ? "check" : "plus");
  icon.classList.toggle("green", ready);
  icon.classList.toggle("yellow", !ready);

  const windows = windowsForWeek(week);
  $("weekScopeLabel").textContent = ui.weekOffset === 0 ? "THIS WEEK" : formatWeekLabel(week[0].date, week.length).toUpperCase();
  $("overlapSummary").textContent = windows.length
    ? `${windows.length} overlap${windows.length === 1 ? "" : "s"} found`
    : "No shared window yet";

  const groupLimit = $("groupHoursLimit");
  const limitHtml = session.guest ? "" : hoursLimitControl(groupLimitKey());
  groupLimit.hidden = !limitHtml;
  if (groupLimit.innerHTML !== limitHtml) groupLimit.innerHTML = limitHtml;

  $("weekLabel").textContent = formatWeekLabel(week[0].date, week.length);
  $("thisWeek").hidden = ui.weekOffset === 0;
  $("peopleCount").textContent = `${session.state.members.length} ${session.state.members.length === 1 ? "PERSON" : "PEOPLE"}`;
}

function renderGrid() {
  const grid = $("calendarGrid");
  const week = currentWeek();
  const slots = currentSlots();
  const mine = me();
  const isMineView = ui.view === "mine";
  const days = visibleDays(week);
  const highlight = isMineView ? null : chosenWindow(week);

  grid.setAttribute("aria-label", isMineView ? "Your availability" : "Group availability");
  grid.style.gridTemplateColumns = `${phoneQuery.matches ? 52 : 62}px repeat(${days.length}, 1fr)`;
  grid.classList.toggle("single-day", days.length === 1);
  const cells = [`<div class="grid-corner">${timeZoneOffsetLabel()}</div>`];

  for (const day of days) {
    cells.push(
      `<div class="day${day.isToday ? " today" : ""}${day.isWeekend ? " weekend" : ""}"><small>${day.label}</small><strong>${day.dayOfMonth}</strong>${day.isToday ? "<span>Today</span>" : ""}</div>`
    );
  }

  let anyTimes = false;
  // Group view: neighbouring hours with the same count (and state) read as one block.
  // Only the look changes; every cell stays, so taps and painting still work per hour.
  const lastKey = [];
  // Group view: one count label per block, in the first hour of the block that no event covers.
  const countLabels = new Map();
  if (!isMineView) {
    days.forEach((day, dayIndex) => {
      const events = groupEventsOn(day);
      const info = slots.map((slot) => {
        const cell = classifySlot(session.state.members, day.date, slot.hour);
        const covered = events.some((event) => event.start < cell.end.getTime() && event.end > cell.start.getTime());
        return { cell, covered, key: cell.shared > 0 ? `${cell.state}|${cell.free.length}/${cell.shared}` : null };
      });
      let i = 0;
      while (i < info.length) {
        if (info[i].key === null) {
          i += 1;
          continue;
        }
        let j = i;
        while (j + 1 < info.length && info[j + 1].key === info[i].key) j += 1;
        const pick = Array.from({ length: j - i + 1 }, (_, k) => i + k).find((k) => !info[k].covered) ?? i;
        const { free, shared } = info[pick].cell;
        countLabels.set(`${dayIndex}:${pick}`, shared === free.length ? `All ${shared} free` : `${free.length} of ${shared} free`);
        i = j + 1;
      }
    });
  }
  for (const [slotIndex, slot] of slots.entries()) {
    cells.push(`<div class="time-label">${slot.showLabel ? formatHour(slot.hour) : ""}</div>`);
    for (const [dayIndex, day] of days.entries()) {
      const cell = isMineView ? classifySlot(mine ? [mine] : [], day.date, slot.hour) : classifySlot(session.state.members, day.date, slot.hour);
      // Nobody has said anything about this hour yet: that isn't "busy".
      if (cell.shared > 0) anyTimes = true;
      const key = !isMineView && cell.shared > 0 ? `${cell.state}|${cell.free.length}/${cell.shared}` : null;
      const continues = key !== null && lastKey[dayIndex] === key;
      lastKey[dayIndex] = key;
      const label = countLabels.get(`${dayIndex}:${slotIndex}`);
      const className = (isMineView ? mineSlotClass(cell, mine) : cell.shared === 0 ? "no-times" : cell.state) + (continues ? " run-cont" : "");
      const selected = ui.selectedSlot && ui.selectedSlot.iso === day.iso && ui.selectedSlot.hour === slot.hour;
      const inWindow = highlight && cell.start >= highlight.start && cell.start < highlight.end;
      const windowEdge = inWindow
        ? `${cell.start.getTime() === highlight.start.getTime() ? " window-start" : ""}${cell.end.getTime() === highlight.end.getTime() ? " window-end" : ""}`
        : "";
      cells.push(
        `<div class="slot ${className}${selected ? " selected" : ""}${inWindow ? ` in-window${windowEdge}` : ""}" role="gridcell" tabindex="0"` +
          ` data-iso="${day.iso}" data-hour="${slot.hour}"` +
          ` aria-label="${escapeAttribute(slotLabel(day, slot, cell, isMineView))}">` +
          // Group view: the count is text, so the grid reads without colour.
          (label ? `<span class="slot-count">${escapeHtml(label)}</span>` : "") +
          `</div>`
      );
    }
  }

  grid.innerHTML = cells.join("");
  grid.classList.toggle("editing", isMineView);
  // On a phone only one day is drawn, so check the whole week before saying nobody has times.
  const weekHasTimes = anyTimes || (!isMineView && week.some((day) => slots.some((slot) => classifySlot(session.state.members, day.date, slot.hour).shared > 0)));
  $("gridEmpty").hidden = isMineView || weekHasTimes;
  $("groupLegend").hidden = isMineView;
  $("mineLegend").hidden = !isMineView;
  $("editHint").hidden = !isMineView;
  $("mineActions").hidden = !isMineView;
  $("groupViewTab").classList.toggle("active", !isMineView);
  $("mineViewTab").classList.toggle("active", isMineView);
  $("groupViewTab").setAttribute("aria-selected", String(!isMineView));
  $("mineViewTab").setAttribute("aria-selected", String(isMineView));

  renderEventLayer(days, slots, isMineView);
  renderDayStrip(week);
  renderBestTimes(week);
  renderSelectedWindow(week);
}

/* Day picker, best-time cards and swipes (phones). Wired once, not on every redraw. */

function showDay(index) {
  const week = currentWeek();
  ui.dayIndex = Math.min(Math.max(index, 0), week.length - 1);
  renderGrid();
}

$("gridEmptyAdd").addEventListener("click", () => $("editOwnAvailability").click());

$("dayStrip").addEventListener("click", (event) => {
  const pill = event.target.closest("[data-day-index]");
  if (pill) showDay(Number(pill.dataset.dayIndex));
});

$("bestTimes").addEventListener("click", (event) => {
  const card = event.target.closest("[data-window]");
  if (!card) return;
  const week = currentWeek();
  const window = windowsForWeek(week).find((entry) => entry.start.getTime() === Number(card.dataset.window));
  if (!window) return;
  ui.selectedWindow = window.start.getTime();
  ui.dayIndex = week.findIndex((day) => day.iso === window.day.iso);
  renderGrid();
  $("selectedWindow").scrollIntoView({ behavior: "smooth", block: "nearest" });
});

// Swipe between days on phones (group view only; "My availability" uses drag to paint).
let swipe = null;
$("calendarGrid").addEventListener("pointerdown", (event) => {
  swipe = phoneQuery.matches && ui.view !== "mine" ? { x: event.clientX, y: event.clientY } : null;
});
$("calendarGrid").addEventListener("pointerup", (event) => {
  if (!swipe) return;
  const dx = event.clientX - swipe.x;
  const dy = event.clientY - swipe.y;
  swipe = null;
  if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) showDay(dayIndexFor(currentWeek()) + (dx < 0 ? 1 : -1));
});

phoneQuery.addEventListener("change", () => renderGrid());

/**
 * Named events on the group view: everything people let this group see (name
 * and place), plus your own events, which only you see by name. "My
 * availability" stays plain busy/free blocks.
 */
function groupEventsOn(day) {
  const entries = [];
  const mine = me();
  for (const event of eventsOnDay(allMyEvents(), day.date)) {
    if (event.allDay) continue;
    entries.push({ start: +new Date(event.start), end: +new Date(event.end), title: event.title || "Busy", location: event.location || "", who: "You", mine: true, hidden: isHidden(hiddenKeys, event.title) });
  }
  for (const member of session.state.members) {
    if (member.id === mine?.id) continue;
    for (const block of busyBlocksFor(member, day.date) || []) {
      if (!block.title) continue; // busy-only: the colours already say it
      entries.push({ start: block.start, end: block.end, title: block.title, location: block.location || "", who: member.name.split(" ")[0] });
    }
  }
  return entries;
}

/** Whether "My availability" shows your events' names or plain busy blocks. Only you ever see either. */
function showMineDetails() {
  const toggle = document.getElementById("mineDetailsToggle");
  if (toggle && toggle.dataset.ready) return toggle.checked;
  try {
    return window.localStorage.getItem(STORAGE.mineDetails) === "1";
  } catch {
    return false;
  }
}

/** "My availability": your calendar's events, as plain busy blocks or, with details on, named events. */
function mineBlocksOn(day) {
  const details = showMineDetails();
  return eventsOnDay(allMyEvents(), day.date)
    .filter((event) => !event.allDay)
    .map((event) => details
      ? { start: +new Date(event.start), end: +new Date(event.end), title: event.title || "Busy", location: event.location || "", mine: true, hidden: isHidden(hiddenKeys, event.title) }
      : { start: +new Date(event.start), end: +new Date(event.end), block: true });
}

function renderEventLayer(days, slots, isMineView) {
  const grid = $("calendarGrid");
  if (!slots.length) return;
  const first = slots[0].hour;
  const last = slots[slots.length - 1].hour + 1;
  const chips = [];
  for (const day of days) {
    const top = grid.querySelector(`.slot[data-iso="${day.iso}"][data-hour="${first}"]`);
    const bottom = grid.querySelector(`.slot[data-iso="${day.iso}"][data-hour="${last - 1}"]`);
    if (!top || !bottom) continue;
    const hourPx = (bottom.offsetTop + bottom.offsetHeight - top.offsetTop) / (last - first);
    const from = new Date(day.date);
    from.setHours(first, 0, 0, 0);
    const to = new Date(day.date);
    to.setHours(last, 0, 0, 0);
    const today = (isMineView ? mineBlocksOn(day) : groupEventsOn(day))
      .map((entry) => ({ ...entry, from: entry.start, start: Math.max(entry.start, +from), end: Math.min(entry.end, +to) }))
      .filter((entry) => entry.end > entry.start)
      .sort((a, b) => a.start - b.start || b.end - a.end);
    // Side-by-side lanes for events that overlap.
    const lanes = [];
    for (const entry of today) {
      entry.lane = lanes.findIndex((end) => end <= entry.start);
      if (entry.lane === -1) entry.lane = lanes.push(0) - 1;
      lanes[entry.lane] = entry.end;
    }
    for (const entry of today) {
      const overlapping = today.filter((other) => other.start < entry.end && other.end > entry.start);
      const laneCount = Math.max(...overlapping.map((other) => other.lane)) + 1;
      const width = (top.offsetWidth - 6) / laneCount;
      const time = `${formatClock(new Date(entry.from))} – ${formatClock(new Date(entry.end))}`;
      const height = Math.max(entry.block ? 8 : 20, ((entry.end - entry.start) / 3600000) * hourPx - 2);
      const place = `top:${top.offsetTop + ((entry.start - from) / 3600000) * hourPx + 1}px;height:${height}px;` +
        `left:${top.offsetLeft + 3 + entry.lane * width}px;width:${width - 2}px`;
      if (entry.block) {
        chips.push(`<div class="busy-block" aria-hidden="true" title="Busy · ${escapeAttribute(time)}" style="${place}"></div>`);
        continue;
      }
      const detail = [entry.who, entry.location].filter(Boolean).join(" · ");
      // Only whole lines: as many meta lines as the chip has room for, merged into one when short.
      const meta = [detail, time].filter(Boolean);
      const room = chipMetaLines(height);
      const lines = room >= meta.length ? meta : room >= 1 ? [meta.join(" · ")] : [];
      chips.push(
        `<div class="event-chip${entry.mine ? " mine" : ""}${entry.hidden ? " private" : ""}" aria-hidden="true" title="${escapeAttribute([entry.title, detail, time].filter(Boolean).join(" · "))}"` +
          ` style="${place}">` +
          `${entry.hidden ? svgIcon("lock") : ""}<strong>${escapeHtml(entry.title)}</strong>` +
          `${lines.map((line) => `<small>${escapeHtml(line)}</small>`).join("")}</div>`
      );
    }
  }
  grid.insertAdjacentHTML("beforeend", chips.join(""));
}

/**
 * How many 9px meta lines fit under a chip's title at this height. Mirrors
 * .event-chip in styles.css: 3px padding top and bottom, 10px title and 9px
 * meta lines at line-height 1.25.
 */
function chipMetaLines(height) {
  const PADDING = 6;
  const TITLE = 12.5;
  const META = 11.25;
  return Math.max(0, Math.floor((height - PADDING - TITLE + 0.25) / META));
}

// Chip positions come from the laid-out cells, so redraw when the grid resizes.
let gridWidth = 0;
new ResizeObserver(([entry]) => {
  if (Math.round(entry.contentRect.width) === gridWidth) return;
  gridWidth = Math.round(entry.contentRect.width);
  renderGrid();
}).observe($("calendarGrid"));

function renderDayStrip(week) {
  const strip = $("dayStrip");
  const active = dayIndexFor(week);
  const openDays = new Set(upcomingWindows(week).map((window) => window.day.iso));
  strip.innerHTML = week
    .map(
      (day, index) =>
        `<button type="button" class="day-pill${index === active ? " active" : ""}${day.isToday ? " today" : ""}" data-day-index="${index}" aria-pressed="${index === active}" aria-label="${escapeAttribute(day.longLabel)}">` +
        `<small>${day.label}</small><strong>${day.dayOfMonth}</strong><i class="${openDays.has(day.iso) ? "open" : ""}"></i></button>`
    )
    .join("");
}

function renderBestTimes(week) {
  const container = $("bestTimes");
  const top = upcomingWindows(week).slice(0, 3);
  if (ui.view === "mine" || !top.length) {
    container.hidden = true;
    return;
  }
  const sharing = session.state.members.filter((member) => member.sharesSchedule !== false).length;
  const selected = chosenWindow(week);
  container.hidden = false;
  container.innerHTML =
    `<p class="best-label">Best times</p><div class="best-list">` +
    top
      .map((window) => {
        const key = window.start.getTime();
        const everyone = sharing && window.memberIds.length >= sharing;
        const who = everyone ? "Everyone free" : `${window.memberIds.length} free`;
        return `<button type="button" class="best-card${selected && selected.start.getTime() === key ? " active" : ""}" data-window="${key}">` +
          `<small>${escapeHtml(formatDayStamp(window.start))}</small>` +
          `<strong>${escapeHtml(formatClock(window.start))} – ${escapeHtml(formatClock(window.end))}</strong>` +
          `<span>${who} · ${window.hours} hr${window.hours === 1 ? "" : "s"}</span></button>`;
      })
      .join("") +
    `</div>`;
}

/**
 * Editing means "mark when you're busy", so a week you have not shared yet
 * reads as free rather than as an unreadable block of hatching. The group view
 * still treats it as unknown until you actually share something.
 */
function mineSlotClass(cell, mine) {
  if (!mine) return "unknown";
  if (cell.unknown.length) return "mine-free";
  return cell.free.length ? "mine-free" : "mine-busy";
}

function slotLabel(day, slot, cell, isMineView) {
  const when = `${day.longLabel} ${formatHour(slot.hour)}`;
  if (isMineView) {
    if (cell.unknown.length) return `${when}, free, not shared yet`;
    return `${when}, you are ${cell.free.length ? "free" : "busy"}`;
  }
  if (cell.shared === 0) return `${when}, no times yet`;
  if (cell.state === "overlap") return `${when}, everyone free`;
  if (cell.state === "partial") return `${when}, ${cell.free.length} free, ${cell.busy.length} busy`;
  return `${when}, no shared free time`;
}

function describeSlot(day, slot, cell) {
  const when = `${day.longLabel}, ${formatHour(slot.hour)}`;
  if (ui.view === "mine") {
    if (cell.unknown.length) return `${when} — free, but this week is not shared with your group yet.`;
    return `${when} — you are ${cell.free.length ? "free" : "busy"}.`;
  }
  const parts = [];
  if (cell.free.length) parts.push(`Free: ${cell.free.map((member) => member.name).join(", ")}`);
  if (cell.busy.length) {
    const showDetails = session.state.privacy === "details";
    parts.push(
      `Busy: ${cell.busy
        .map((entry) => (showDetails && entry.title ? `${entry.member.name} (${entry.title})` : entry.member.name))
        .join(", ")}`
    );
  }
  if (cell.unknown.length) parts.push(`No times yet: ${cell.unknown.map((member) => member.name).join(", ")}`);
  return `${when}: ${parts.join(" · ") || "nobody has shared times yet."}`;
}

function renderSelectedWindow(week) {
  const chosen = chosenWindow(week);
  const container = $("selectedWindow");

  if (!chosen || ui.view === "mine") {
    container.hidden = true;
    return;
  }
  container.hidden = false;
  $("selectedWindowTitle").textContent = `${formatDayStamp(chosen.start)} · ${formatClock(chosen.start)} – ${formatClock(chosen.end)}`;
  $("selectedWindowDetail").textContent = describeWindow(chosen, session.state.members.filter((member) => member.sharesSchedule !== false).length);
}

function renderPeople() {
  const grid = $("peopleGrid");
  const week = currentWeek();
  const cards = session.state.members.map((member) => {
    const isYou = member.id === memberId;
    const sharedThisWeek = week.some((day) => isSharingOn(member, day.date));
    const status = member.pending
      ? "Waiting for times"
      : member.sharesSchedule === false
        ? "Schedule private"
        : sharedThisWeek
          ? "✓ All set"
          : "Needs update";
    const statusClass = status === "✓ All set" ? "person-status" : "person-status muted";
    return `<article class="person-card${isYou ? " is-you" : ""}${member.pending ? " pending" : ""}">
      ${isYou || !canRemoveMembers() ? "" : `<button class="card-remove member-only" data-remove-member="${escapeAttribute(member.id)}" aria-label="Remove ${escapeAttribute(member.name)}">${svgIcon("x")}</button>`}
      <div class="person-top"><div class="avatar ${member.palette}">${escapeHtml(member.initials)}</div><span class="presence${sharedThisWeek ? "" : " away"}"></span></div>
      <strong>${escapeHtml(member.name)}${isYou && !/^you$/i.test(member.name.trim()) ? ' <span class="person-badge">YOU</span>' : !isYou && member.guest ? ' <span class="person-badge guest">GUEST</span>' : ""}</strong>
      <small>Updated ${escapeHtml(formatRelative(member.updatedAt))}</small>
      <span class="${statusClass}">${escapeHtml(status)}</span>
    </article>`;
  });

  cards.push(`<article class="person-card add-person" id="addPerson" role="button" tabindex="0"><div class="add-icon">${svgIcon("plus")}</div><strong>Add someone</strong><small>${groupKind() === "organization" ? "Invite someone to join" : "Invite a friend to join"}</small></article>`);
  grid.innerHTML = cards.join("");
}

// Someday bucket list (lib/someday.js). Behind the `someday` flag (off); tests turn it on
// with window.WADDLE_FLAG_OVERRIDES. Guests get titles and counts from the server.
function somedayEnabled() {
  return flagOn("someday", window.WADDLE_FLAG_OVERRIDES || {});
}
// Owner and organizers can pick who looks after a Someday idea (the server enforces the same rule).
function canPickSomedayOrganizer() {
  if (session.guest) return false;
  const me = session.state.members?.find((member) => member.id === memberId);
  return Boolean(ui.user?.id && (session.state.ownerId === ui.user.id || me?.role === "organizer"));
}
// Suggested changes: members suggest, an organizer or the owner accepts or declines (lib/someday.js).
function somedaySuggestionsHtml(item) {
  if (session.guest || item.archived) return "";
  const members = session.state.members || [];
  const rows = (item.proposals || []).map((entry) => {
    const who = members.find((member) => member.id === entry.by)?.name || "A member";
    const parts = [];
    if (entry.changes.title) parts.push(`name "${entry.changes.title}"`);
    if (entry.changes.note !== undefined) parts.push(entry.changes.note ? `note "${entry.changes.note}"` : "no note");
    if (entry.changes.kind !== undefined) parts.push(`kind ${BUCKET_KINDS.find((kind) => kind.key === entry.changes.kind)?.label || "none"}`);
    if (entry.changes.wishDate !== undefined) parts.push(entry.changes.wishDate ? `by ${entry.changes.wishDate}` : "no date");
    if (entry.changes.costBand !== undefined) parts.push(entry.changes.costBand ? `cost ${entry.changes.costBand}` : "no cost");
    const decide = canPickSomedayOrganizer()
      ? `<span class="someday-decide"><button type="button" data-someday-decide="accept" data-someday-item="${escapeAttribute(item.id)}" data-someday-proposal="${escapeAttribute(entry.id)}">Accept</button><button type="button" class="quiet" data-someday-decide="decline" data-someday-item="${escapeAttribute(item.id)}" data-someday-proposal="${escapeAttribute(entry.id)}">Decline</button></span>`
      : "";
    return `<div class="someday-suggestion"><small>${escapeHtml(who)} suggests ${escapeHtml(parts.join(", "))}</small>${decide}</div>`;
  }).join("");
  const suggest = item.doneAt || !memberId ? "" : `<details class="someday-suggest"><summary>Suggest a change</summary><label class="field-label" for="somedaySuggestTitle-${escapeAttribute(item.id)}">Name</label><input class="text-input" id="somedaySuggestTitle-${escapeAttribute(item.id)}" type="text" maxlength="80" value="${escapeAttribute(item.title)}" data-someday-suggest-title="${escapeAttribute(item.id)}" /><label class="field-label" for="somedaySuggestNote-${escapeAttribute(item.id)}">Note</label><input class="text-input" id="somedaySuggestNote-${escapeAttribute(item.id)}" type="text" maxlength="200" value="${escapeAttribute(item.note || "")}" data-someday-suggest-note="${escapeAttribute(item.id)}" /><button type="button" data-someday-suggest="${escapeAttribute(item.id)}">Send suggestion</button></details>`;
  return rows || suggest ? `<div class="someday-suggestions">${rows}${suggest}</div>` : "";
}
function somedayOrganizerControl(item) {
  const members = (session.state.members || []).filter((member) => member.userId);
  const named = (id) => members.find((member) => member.id === id)?.name || "";
  if (!canPickSomedayOrganizer()) {
    const name = named(item.organizerId);
    return name ? `<small>Organizer: ${escapeHtml(name)}</small>` : "";
  }
  const options = ['<option value="">No organizer</option>']
    .concat(members.map((member) => `<option value="${escapeAttribute(member.id)}"${member.id === item.organizerId ? " selected" : ""}>${escapeHtml(member.name)}</option>`));
  return `<label class="someday-organizer"><span>Organizer</span><select data-someday-organizer="${escapeAttribute(item.id)}">${options.join("")}</select></label>`;
}

function renderSomeday() {
  const section = $("someday");
  const on = somedayEnabled();
  section.hidden = !on;
  if (!on) return;
  $("somedayForm").hidden = session.guest;
  if (!$("somedayKind").options.length || $("somedayKind").options.length === 1) {
    $("somedayKind").innerHTML = '<option value="">Kind (optional)</option>' + BUCKET_KINDS.map((kind) => `<option value="${kind.key}">${kind.label}</option>`).join("");
  }
  const owner = session.state.ownerId;
  const items = session.guest ? session.state.someday || [] : rankSomeday(session.state.someday);
  $("somedayList").innerHTML = items.length
    ? items.map((item) => {
        const count = session.guest ? item.voteCount || 0 : item.votes.length;
        const voted = !session.guest && item.votes.includes(memberId);
        const canArchive = !session.guest && (memberId === item.addedBy || memberId === owner);
        const actions = session.guest
          ? ""
          : `<button type="button" data-someday-vote="${escapeAttribute(item.id)}" aria-pressed="${voted}">${voted ? "Voted" : "Vote"} · ${count}</button>` +
            (item.planId ? `<button type="button" data-someday-open-plan="${escapeAttribute(item.id)}">Open plan</button>` : item.doneAt ? "" : `<button type="button" data-someday-plan="${escapeAttribute(item.id)}">Make a plan</button>`) +
            (item.doneAt ? `<button type="button" data-someday-reopen="${escapeAttribute(item.id)}">Reopen</button>` : `<button type="button" data-someday-done="${escapeAttribute(item.id)}">Done</button>`) +
            (canArchive ? `<button type="button" class="quiet" data-someday-archive="${escapeAttribute(item.id)}">Archive</button>` : "");
        const kindLabel = BUCKET_KINDS.find((kind) => kind.key === item.kind)?.label || "";
        const meta = [kindLabel, item.costBand, item.wishDate ? `by ${item.wishDate}` : ""].filter(Boolean).join(" · ");
        return `<li class="someday-item${item.doneAt ? " done" : ""}"><div><strong>${escapeHtml(item.title)}</strong>${meta ? `<small>${escapeHtml(meta)}</small>` : ""}${item.note ? `<small>${escapeHtml(item.note)}</small>` : ""}${somedaySuggestionsHtml(item)}${item.doneAt && item.doneNote ? `<small class="someday-evidence-text">How it went: ${escapeHtml(item.doneNote)}</small>` : ""}${item.doneAt && !session.guest ? `<span class="someday-evidence"><input class="text-input" type="text" maxlength="200" value="${escapeAttribute(item.doneNote || "")}" placeholder="How did it go?" aria-label="How did it go?" data-someday-evidence-for="${escapeAttribute(item.id)}" /><button type="button" data-someday-evidence="${escapeAttribute(item.id)}">Save</button></span>` : ""}</div><div class="someday-actions">${somedayOrganizerControl(item)}${actions || `<small>${count} vote${count === 1 ? "" : "s"}</small>`}</div></li>`;
      }).join("")
    : '<li class="empty-note">Nothing yet. Add the first thing you\'d like to do.</li>';
}

$("somedayForm").addEventListener("submit", singleFlight(async (event) => {
  event.preventDefault();
  const title = $("somedayInput").value.trim();
  if (!title || !somedayEnabled() || session.guest) return;
  const id = createId("someday");
  let error = "";
  await mutate((draft) => {
    const result = addSomeday(draft.someday || [], { id, title, kind: $("somedayKind").value, wishDate: $("somedayWhen").value, costBand: $("somedayCost").value, memberId, now: new Date().toISOString() });
    if (result.error) error = result.error;
    else draft.someday = result.list;
  }, { note: `Someday: ${title}` });
  if (error) showToast(error);
  else {
    $("somedayInput").value = "";
    $("somedayKind").value = "";
    $("somedayWhen").value = "";
    $("somedayCost").value = "";
    showToast("Added to the bucket list.");
  }
}, () => "submit"));

$("somedayList").addEventListener("change", async (event) => {
  const select = event.target.closest("[data-someday-organizer]");
  if (!select || !somedayEnabled() || !canPickSomedayOrganizer()) return;
  const itemId = select.dataset.somedayOrganizer;
  let error = "";
  await mutate((draft) => {
    const result = setSomedayOrganizer(draft.someday || [], itemId, select.value, true);
    if (result.error) error = result.error;
    else draft.someday = result.list;
  }, { note: "Someday organizer" });
  if (error) showToast(error);
  else showToast(select.value ? "Organizer picked." : "Organizer cleared.");
});
$("somedayList").addEventListener("click", async (event) => {
  const decide = event.target.closest("[data-someday-decide]");
  const suggest = event.target.closest("[data-someday-suggest]");
  if ((!decide && !suggest) || !somedayEnabled() || session.guest) return;
  if (decide) {
    if (!canPickSomedayOrganizer()) return;
    const accept = decide.dataset.somedayDecide === "accept";
    const { somedayItem: itemId, somedayProposal: proposalId } = decide.dataset;
    let error = "";
    await mutate((draft) => {
      const result = decideSomedayProposal(draft.someday || [], itemId, proposalId, accept, true);
      if (result.error) error = result.error;
      else draft.someday = result.list;
    }, { note: "Someday suggestion" });
    showToast(error || (accept ? "Change accepted." : "Suggestion declined."));
    return;
  }
  const itemId = suggest.dataset.somedaySuggest;
  const row = suggest.closest("details");
  const original = (session.state.someday || []).find((item) => item.id === itemId);
  if (!original || !row) return;
  const title = row.querySelector(`[data-someday-suggest-title="${CSS.escape(itemId)}"]`).value.trim();
  const note = row.querySelector(`[data-someday-suggest-note="${CSS.escape(itemId)}"]`).value.trim();
  const changes = {};
  if (title && title !== original.title) changes.title = title;
  if (note !== (original.note || "")) changes.note = note;
  if (!Object.keys(changes).length) return showToast("Change the name or note first.");
  const proposalId = createId("suggest");
  let error = "";
  await mutate((draft) => {
    const result = proposeSomedayChange(draft.someday || [], itemId, changes, { id: proposalId, memberId, now: new Date().toISOString() });
    if (result.error) error = result.error;
    else draft.someday = result.list;
  }, { note: "Someday suggestion" });
  showToast(error || "Suggestion sent. An organizer will decide.");
});
$("somedayList").addEventListener("click", async (event) => {
  const button = event.target.closest("button");
  if (!button || !somedayEnabled() || session.guest) return;
  const { somedayVote, somedayDone, somedayReopen, somedayArchive, somedayEvidence, somedayPlan, somedayOpenPlan } = button.dataset;
  if (somedayEvidence) {
    const input = $("somedayList").querySelector(`[data-someday-evidence-for="${CSS.escape(somedayEvidence)}"]`);
    const text = input ? input.value : "";
    await mutate((draft) => {
      draft.someday = addSomedayEvidence(draft.someday || [], somedayEvidence, text);
    }, { note: "Someday how it went" });
    renderSomeday();
    showToast(text.trim() ? "Saved how it went." : "Cleared how it went.");
  } else if (somedayPlan) {
    // One idea makes one plan: a second press just opens the plan it already has.
    const newId = createId("plan");
    let linkedId = "";
    let error = "";
    await mutate((draft) => {
      const result = linkSomedayPlan(draft.someday || [], somedayPlan, newId);
      if (result.error) {
        error = result.error;
        return;
      }
      if (result.created && (draft.plans || []).length >= LIMITS.plans) {
        error = `You already have ${LIMITS.plans} plans. Remove one first.`;
        return;
      }
      draft.someday = result.list;
      linkedId = result.planId;
      if (result.created) {
        const idea = result.list.find((item) => item.id === somedayPlan);
        draft.plans = [...(draft.plans || []), planFromSomeday(idea, { id: newId, memberId, audience: session.state.name })];
      }
    }, { note: "Someday plan" });
    if (error) showToast(error);
    else {
      ui.planId = linkedId;
      renderPlan();
      renderSomeday();
      showToast("Plan made from this idea.");
    }
  } else if (somedayOpenPlan) {
    const idea = (session.state.someday || []).find((item) => item.id === somedayOpenPlan);
    if (idea?.planId && planIn(session.state, idea.planId)) {
      ui.planId = idea.planId;
      renderPlan();
      showToast("Opened the plan.");
    } else showToast("That plan is gone.");
  } else if (somedayVote) {
    await mutate((draft) => {
      draft.someday = toggleSomedayVote(draft.someday || [], somedayVote, memberId);
    }, { note: "Someday vote" });
  } else if (somedayDone) {
    await mutate((draft) => {
      draft.someday = markSomedayDone(draft.someday || [], somedayDone, new Date().toISOString());
    }, { note: "Someday done" });
  } else if (somedayReopen) {
    await mutate((draft) => {
      draft.someday = reopenSomeday(draft.someday || [], somedayReopen);
    }, { note: "Someday reopened" });
  } else if (somedayArchive) {
    let error = "";
    await mutate((draft) => {
      const result = archiveSomeday(draft.someday || [], somedayArchive, { memberId, ownerId: draft.ownerId });
      if (result.error) error = result.error;
      else draft.someday = result.list;
    }, { note: "Someday archived" });
    if (error) showToast(error);
  }
});

function renderIdeas() {
  const grid = $("ideaGrid");
  const ideas = rankIdeas(session.state.ideas);
  if (!ideas.length) {
    grid.innerHTML = session.guest
      ? '<p class="empty-note">No ideas yet.</p>'
      : '<p class="empty-note">No ideas yet. Add the first one — anything from a walk to a weekend away.</p>';
    return;
  }
  const top = voteCount(ideas[0]);
  grid.innerHTML = ideas
    .map((idea) => {
      const style = IDEA_STYLES.find((entry) => entry.key === idea.style) || IDEA_STYLES[0];
      const voted = hasVoted(idea, memberId);
      const count = voteCount(idea);
      const tag = idea.tag || (count && count === top ? "POPULAR" : "IDEA");
      const photo = safeImageUrl(idea.photo);
      const tile = photo
        ? `<div class="idea-image ${style.key} has-photo" style="background-image:url('${escapeAttribute(photo)}')">`
        : `<div class="idea-image ${style.key}"><span>${style.emoji}</span>`;
      return `<article class="idea-card${count && count === top ? " selected-idea" : ""}">
        ${tile}
          <button class="idea-edit member-only" data-edit-idea="${escapeAttribute(idea.id)}" aria-label="Edit ${escapeAttribute(idea.title)}">${svgIcon("pencil")}</button>
          <button class="heart${voted ? " voted" : ""}" data-vote-idea="${escapeAttribute(idea.id)}" aria-pressed="${voted}" aria-label="${voted ? "Remove your vote for" : "Vote for"} ${escapeAttribute(idea.title)}">${svgIcon(voted ? "heart-fill" : "heart")}</button>
        </div>
        <div class="idea-content">
          <span class="tag ${style.tagClass}">${escapeHtml(tag)}</span>
          <h3>${escapeHtml(idea.title)}</h3>
          <p>${escapeHtml(idea.description)}</p>
          <div class="idea-meta"><span>⌖ ${escapeHtml(idea.location || "Anywhere")}</span><span>${svgIcon("heart")} ${count} vote${count === 1 ? "" : "s"}</span></div>
          <button class="text-button plan-idea member-only" type="button" data-plan-idea="${escapeAttribute(idea.id)}">Plan this ${svgIcon("arrow")}</button>
        </div>
      </article>`;
    })
    .join("");
}

/** Tells the React screens what's on screen (see lib/store.js; src/islands/PlanTabs.tsx and PlanCard.tsx). */
function publishSnapshot(current = currentPlan()) {
  publish({
    plans: session.state.plans || [],
    currentPlanId: current?.id || null,
    guest: Boolean(session.guest),
    card: current ? planCardModel(current) : null,
    // The bill and the Tablemate food (src/islands/BillSplit.tsx, src/islands/FoodPicks.tsx).
    bill: current ? billScreenModel(current, session.state.members, memberId, formerIds()) : null,
    food: current ? { blendId: foodBlendId(current.foodBlendId) || "", chosenPlace: current.chosenPlace || "" } : null,
    // For "Need ideas?" and "Happening near you" (src/islands/IdeaSuggestions.tsx).
    ideaTitles: session.state.ideas.map((idea) => idea.title),
    groupSize: session.state.members.filter((member) => !member.pending).length,
    city: session.state.settings.city || "",
    signedIn: Boolean(ui.user),
    // Together (src/islands/Together.tsx): the passport stamps and the memories written on them.
    stamps: mergeStamps(session.state.stamps, session.state.plans || []),
    memories: session.state.memories || [],
    members: session.state.members.filter((member) => !member.pending).map((member) => ({ id: member.id, name: member.name })),
    me: memberId,
    memoryLimit: MEMORY_TEXT,
  });
}

function renderPlan() {
  const plan = currentPlan();
  $("tentativePlanSection").hidden = !plan;
  syncTablematePickRow(plan);
  publishSnapshot(plan || null);
}

/** Everything the React plan card (src/islands/PlanCard.tsx) shows, worked out here so it reads one finished picture. */
/** Where: the place options to vote on, the suggested one and the picked one (lib/places.js). */
function placesModel(plan, byId) {
  const places = plan.places || [];
  const best = suggestBestPlace(places);
  const pick = combinedPick(plan);
  const decideBy = normalizeDecideBy(plan.decideBy);
  return {
    items: places.map((place) => {
      const names = place.voters.map((id) => byId.get(id)?.name).filter(Boolean);
      return {
        id: place.id,
        name: place.name,
        url: place.url || "",
        votes: place.voters.length,
        mine: place.voters.includes(memberId),
        picked: place.id === plan.chosenPlace,
        canRemove: place.addedBy === memberId,
        voters: names.length ? `Votes: ${names.join(", ")}` : "No votes yet",
      };
    }),
    best: best && best.id !== plan.chosenPlace ? { id: best.id, name: best.name, reason: best.reason } : null,
    canAdd: Boolean(me()) && places.length < PLACE_LIMITS.perPlan,
    canPick: !session.guest,
    // The one card to RSVP to: the picked time and the picked place together.
    combined: pick ? `${formatDayStamp(new Date(pick.start))} at ${formatClock(new Date(pick.start))}${pick.place ? ` · ${pick.place.name}` : ""}` : "",
    decideBy: decideBy && !plan.chosen ? `Decide by ${formatDayStamp(new Date(`${decideBy}T12:00:00`))}` : "",
  };
}

/** One line under the plan's lead: the next step and who still has to answer. */
function planStatusLine(plan, chosen) {
  if (chosen) return "Next step: answer below, Going or Can't make it.";
  const others = session.state.members.filter((member) => !member.pending && member.id !== plan.createdBy);
  if (!others.length) return "Next step: tap the heart on times that work.";
  const waiting = membersWithoutVote(session.state, plan);
  if (!waiting.length) return `Next step: pick the best time. Everyone has voted (${others.length} of ${others.length}).`;
  const names = waiting.slice(0, 3).map((member) => member.name).join(", ");
  const more = waiting.length > 3 ? ` and ${waiting.length - 3} more` : "";
  return `Next step: tap the heart on times that work. ${others.length - waiting.length} of ${others.length} have voted. Waiting on ${names}${more}.`;
}

function planCardModel(plan) {
  const scope = planScopeLabel(plan);
  const occurrence = nextOccurrence(plan);
  const repeats = plan.repeat && plan.repeat !== "none" ? ` · ${repeatLabel(plan.repeat).toLowerCase()}` : "";
  // "Do it again": say which round this is and when the last one was.
  const again = plan.cadence
    ? ` · ${cadenceLabel(plan.cadence).replace(/ \(.*\)$/, "").toLowerCase()}${plan.lastDoneAt ? `, last time ${formatDayStamp(new Date(plan.lastDoneAt))}` : ""}`
    : "";
  const chosen = Boolean(plan.chosen);
  const candidates = timeOptionsForPlan(plan, { all: true });
  const byId = new Map(session.state.members.map((member) => [member.id, member]));
  return {
    id: plan.id,
    chosen,
    // Only the person who made a plan, or the organizer, can edit or remove it.
    canManage: !session.guest && (session.slug === DEMO_SLUG || !session.state.ownerId || session.state.ownerId === ui.user?.id || plan.createdBy === memberId || session.state.members.find((entry) => entry.id === memberId)?.role === "organizer"),
    title: plan.location ? `${plan.activity} · ${plan.location}` : plan.activity,
    leftNote: plan.leftNote ? leftNoteText(plan.leftNote) : "",
    timing: (occurrence
      ? `${repeats ? "Next up" : "Pencilled in for"} ${formatDayStamp(occurrence.start)} at ${formatClock(occurrence.start)} with ${plan.audience}${repeats}`
      : `${scope} with ${plan.audience}${repeats}`) + again,
    badge: chosen ? (repeats ? "Repeating" : "Pencilled in") : "No date yet",
    label: `${chosen ? "PLAN" : "TENTATIVE PLAN"}${plan.round > 1 ? ` · ROUND ${plan.round}` : ""}`,
    eyebrow: chosen ? "IT'S A PLAN" : "TENTATIVE: NO DATE YET",
    heading: chosen ? "See you there" : "It's on. When works?",
    lead: chosen ? "The time is picked. Let everyone know if you're in." : "The plan is set; the date isn't. Vote on a time, or suggest one.",
    // Next step and who has answered, in words, so the card says it without opening anything.
    status: planStatusLine(plan, chosen),
    // No date yet: the times to vote on open from "Vote on a time"; "Suggest a time" adds one.
    voteOpen: Boolean(ui.voteOpen),
    nudge: nudgeModel(plan),
    best: bestTimeModel(plan, candidates),
    optionsLabel: chosen ? "Other times" : "Tap the heart on every time that works",
    canPick: !session.guest,
    options: candidates.slice(0, 5).map((option) => {
      const names = option.voters.map((id) => byId.get(id)?.name).filter(Boolean);
      return {
        key: option.start.toISOString(),
        label: formatWindow(option),
        votes: option.voters.length,
        mine: option.voters.includes(memberId),
        voters: names.length ? `Votes: ${names.join(", ")}` : "No votes yet",
        start: option.start.getTime(),
        end: option.end.getTime(),
      };
    }),
    places: placesModel(plan, byId),
    rsvp: rsvpModel(plan, occurrence),
    calendar: calendarAddModel(plan),
    canComment: Boolean(me()),
    comments: (plan.comments || []).map((comment) => {
      const author = byId.get(comment.memberId);
      const mine = comment.memberId === memberId;
      const name = mine ? "You" : author?.name || "Someone";
      return {
        id: comment.id,
        mine,
        name,
        initials: author?.initials || initialsFor(name),
        palette: author?.palette || "avatar-lilac",
        when: formatRelative(comment.at),
        text: comment.text,
      };
    }),
  };
}

/**
 * "Best time": the one candidate to suggest, from the time votes and who is
 * free. Only a suggestion: someone still taps to pick it, so the group is
 * never committed to a time by itself.
 */
function bestTimeModel(plan, candidates) {
  if (plan.chosen) return null;
  const length = settings().minWindowHours * 3600 * 1000;
  const members = session.state.members.filter((member) => !member.pending);
  const scored = candidates.map((option) => ({
    ...option,
    free: whoIsFree(members, option.start, new Date(Math.min(option.start.getTime() + length, option.end.getTime()))).free.length,
  }));
  const best = suggestBestTime(scored, { memberCount: members.length });
  if (!best) return null;
  return {
    when: `${formatDayStamp(best.start)} at ${formatClock(best.start)}`,
    reason: best.reason || "",
    start: best.start.getTime(),
    end: best.end.getTime(),
  };
}

/* What the React plan card can ask for */

provide("sharePlan", () => sharePlan());
provide("editPlan", () => {
  ui.pendingWindow = null;
  openPlanDialog(currentPlan());
});
provide("pickTime", singleFlight((start, end) => pickPlanTime(new Date(start), end || null)));
provide("toggleVotes", () => {
  ui.voteOpen = !ui.voteOpen;
  renderPlan();
});

provide("deleteComment", async (id) => {
  const planId = currentPlan()?.id;
  await mutate((draft) => {
    const plan = planIn(draft, planId);
    if (plan) plan.comments = removeComment(plan.comments, id, memberId);
  });
  showToast("Comment deleted.");
});

/** Together: a memory on a finished plan's stamp. Returns whether it was saved. */
provide("addMemory", singleFlight(async (stamp, text) => {
  const body = String(text || "").replace(/\s+/g, " ").trim().slice(0, MEMORY_TEXT);
  if (!body || !stamp?.planId || !stamp?.at || !me()) return false;
  const id = createId("mem");
  const createdAt = new Date().toISOString();
  await mutate(
    (draft) => {
      draft.memories = addMemoryTo(draft.memories, { id, planId: stamp.planId, at: stamp.at, authorId: memberId, text: body, createdAt });
    },
    { note: `${displayName()} wrote a memory` }
  );
  return (session.state.memories || []).some((memory) => memory.id === id);
}));

provide("deleteMemory", async (id) => {
  await mutate((draft) => {
    draft.memories = removeOwnMemory(draft.memories, id, memberId);
  }, { note: "Memory removed" });
  showToast("Memory removed.");
});

/** Returns whether the comment landed, so the card can give the words back if it didn't (offline guest, a lost race). */
provide("addComment", singleFlight(async (text) => {
  const planId = currentPlan()?.id;
  if (!text || !planId || !me()) return false;
  const id = createId("c");
  await mutate(
    (draft) => {
      const plan = planIn(draft, planId);
      if (plan) plan.comments = addComment(plan.comments, { id, memberId, text });
    },
    { note: `${displayName()} commented on the plan` }
  );
  return (planIn(session.state, planId)?.comments || []).some((comment) => comment.id === id);
}));

/** Suggested windows plus any time someone has voted for, most votes first (five, or `all`). */
function timeOptionsForPlan(plan, { all = false } = {}) {
  const now = new Date();
  const length = settings().minWindowHours * 3600 * 1000;
  const votes = plan.timeVotes || {};
  const byStart = new Map(suggestionsForPlan(plan).map((window) => [window.start.toISOString(), { start: window.start, end: window.end }]));
  for (const key of Object.keys(votes)) {
    if (!byStart.has(key)) byStart.set(key, { start: new Date(key), end: new Date(new Date(key).getTime() + length) });
  }
  const chosen = plan.chosen ? new Date(plan.chosen).toISOString() : null;
  return [...byStart.entries()]
    .filter(([key, option]) => key !== chosen && option.end > now)
    .map(([key, option]) => ({ ...option, voters: votes[key] || [] }))
    .sort((a, b) => b.voters.length - a.voters.length || a.start - b.start)
    .slice(0, all ? undefined : 5);
}

/** "Sam and Jo left, so their votes were removed." */
function leftNoteText(note) {
  const names = note.names || [];
  const who = names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names[0] || "Someone";
  return `${who} left, so their votes were removed.`;
}

function rsvpModel(plan, occurrence) {
  if (!occurrence) return null;
  const groups = rsvpSummary(plan, occurrence, session.state.members);
  const names = (list) => list.map((member) => member.name).join(", ");
  const answers = rsvpAnswers(plan, occurrence);
  const notes = rsvpNotes(plan, occurrence);
  return {
    mine: answers[memberId] || null,
    note: notes[memberId] || "",
    // Short reasons for "maybe" and "can't make it", shown to the group (never a place or event name).
    reasons: session.state.members
      .filter((member) => notes[member.id] && answers[member.id])
      .map((member) => ({ name: member.name, answer: answers[member.id], note: notes[member.id] })),
    summary: [
      // A suggestion only: the group still picks the time (lib/quorum.js).
      quorumText(quorumStatus(plan, occurrence, session.state.members)),
      plan.rsvp?.stale ? `${plan.rsvp.stale.yes} said yes to the earlier time. Check again.` : "",
      groups.yes.length ? `Going: ${names(groups.yes)}` : "",
      groups.maybe.length ? `Maybe: ${names(groups.maybe)}` : "",
      groups.no.length ? `Can’t: ${names(groups.no)}` : "",
      groups.waiting.length ? `${groups.waiting.length} haven’t answered` : "",
    ].filter(Boolean).join(" · "),
  };
}

/* Add to calendar */

function addedRecords() {
  return readJson(STORAGE.added, {});
}

/** The key names this plan at this exact time, so moving it re-enables adding. */
function addedKey(plan) {
  return `${planUid(plan, session.slug)}|${plan.chosen}|${plan.chosenEnd || ""}|${plan.repeat || "none"}`;
}

function calendarAddModel(plan) {
  if (!plan?.chosen) return null;
  const record = addedRecords()[addedKey(plan)] || {};
  return {
    googleUrl: googleCalendarUrl(plan, { url: groupLink({ invite: false }) }) || "#",
    google: Boolean(record.google),
    ics: Boolean(record.ics),
    // Google's add link can't tell it's the same event, so say so plainly
    // rather than letting a second tap quietly make a duplicate.
    note: record.google
      ? "Already added to Google from this device — only add again if you deleted it."
      : record.ics
        ? "Opening the file again updates the same event rather than adding another."
        : "",
  };
}

function markAdded(plan, kind) {
  const records = addedRecords();
  const key = addedKey(plan);
  records[key] = { ...records[key], [kind]: new Date().toISOString() };
  // Keep the record small: drop the oldest beyond 50 plans.
  const entries = Object.entries(records).sort((a, b) => String(b[1].google || b[1].ics).localeCompare(String(a[1].google || a[1].ics)));
  writeJson(STORAGE.added, Object.fromEntries(entries.slice(0, 50)));
  renderPlan();
}

function planScopeLabel(plan) {
  if (plan.timing === "range" && plan.start && plan.end) return `Looking between ${plan.start} and ${plan.end}`;
  if (plan.timing === "month") return "Looking for a time this month";
  if (plan.timing === "later") return "Looking for a time later";
  return "Looking for a time this week";
}

/** Searches real availability over the plan's range instead of canned times. */
function suggestionsForPlan(plan) {
  const today = new Date();
  let from = startOfWeek(today, settings().weekStartsOn);
  let weeks = 1;
  if (plan.timing === "month") weeks = 5;
  else if (plan.timing === "later") {
    from = addDays(from, 28);
    weeks = 8;
  } else if (plan.timing === "range" && plan.start && plan.end) {
    from = startOfWeek(new Date(`${plan.start}T00:00:00`), settings().weekStartsOn);
    const span = Math.ceil((new Date(`${plan.end}T23:59:59`) - from) / (7 * 24 * 3600 * 1000));
    weeks = Math.min(12, Math.max(1, span));
  }

  const limits = plan.timing === "range" && plan.start && plan.end
    ? { min: new Date(`${plan.start}T00:00:00`), max: new Date(`${plan.end}T23:59:59`) }
    : null;

  const found = [];
  for (let index = 0; index < weeks && found.length < 3; index += 1) {
    const week = buildWeek(addDays(from, index * 7), { today });
    for (const window of windowsForWeek(week)) {
      if (window.end < today) continue;
      if (limits && (window.start < limits.min || window.start > limits.max)) continue;
      found.push(window);
      if (found.length >= 3) break;
    }
  }
  return found;
}

/** Returns the block without its event title. */
function withoutTitle(block) {
  const copy = { ...block };
  delete copy.title;
  return copy;
}

function renderActivityBadge() {
  const latest = session.state.activity[0];
  const seen = window.localStorage.getItem(STORAGE.seen(session.slug));
  const notices = unseenCount(myNotices(), readJson(STORAGE.noticesSeen(session.slug), []));
  $("activityDot").hidden = (!latest || latest.at === seen) && !notices;
}

/** The bell's "For you" items for the person at this browser. */
function myNotices() {
  if (session.needsSignIn || !me()) return [];
  return notificationsFor({ state: session.state, memberId, now: new Date() });
}

/** Only http(s) image URLs are allowed into a CSS url() value. */
function safeImageUrl(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  if (raw.startsWith("data:")) return isSafeImageDataUrl(raw) ? raw : "";
  try {
    const parsed = new URL(raw, window.location.href);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return "";
    return parsed.href.replace(/["\\]/g, "");
  } catch {
    return "";
  }
}

/* ------------------------------------------------------ getting started */

/** Copy and the existing UI each step opens; which steps are done is lib/checklist.js. */
const CHECKLIST_STEPS = {
  name: {
    icon: "pencil",
    action: "Name it",
    doneAction: "Rename",
    hint: () => "Give it something friendlier than its link.",
    doneHint: () => `Called \u201c${session.state.name}\u201d.`,
    open: () => {
      $("settingsButton").click();
      $("settingWorkspaceName")?.select();
    },
  },
  times: {
    icon: "calendar",
    action: "Add times",
    doneAction: "Edit",
    hint: () => "Paint the hours you are free this week.",
    doneHint: () => "Your times are in.",
    open: () => $("editOwnAvailability").click(),
  },
  invite: {
    icon: "user-plus",
    action: "Invite",
    doneAction: "Invite more",
    hint: () => {
      const count = session.state.members.length;
      const who = groupKind() === "organization" ? ["one more person", "two people", "a few people"] : ["one more friend", "two friends", "a few friends"];
      const wanted = count === 2 ? who[0] : count === 1 ? who[1] : who[2];
      return `${count} ${count === 1 ? "person" : "people"} so far. Share the link with ${wanted}.`;
    },
    doneHint: () => `${session.state.members.length} people are in.`,
    open: () => $("inviteButton").click(),
  },
};

let checklistDismissed = readChecklistDismissed();
let checklistMarkup = "";
let checklistDone = {};

function readChecklistDismissed() {
  try {
    return window.localStorage.getItem(STORAGE.checklistDismissed(session.slug)) === "1";
  } catch {
    return false;
  }
}

function writeChecklistDismissed() {
  try {
    window.localStorage.setItem(STORAGE.checklistDismissed(session.slug), "1");
  } catch {
    /* Without storage the card stays hidden until the page reloads. */
  }
}

function checklistStepMarkup(step, index) {
  const copy = CHECKLIST_STEPS[step.id];
  const hint = step.done ? copy.doneHint() : copy.hint();
  const buttonClass = step.done ? "text-button" : "outline-button";
  return `<li class="checklist-step${step.done ? " is-done" : ""}" data-step="${escapeAttribute(step.id)}">
    <span class="checklist-mark" aria-hidden="true">${step.done ? svgIcon("check") : index + 1}</span>
    <div class="checklist-text">
      <strong>${escapeHtml(step.label)}<span class="checklist-sr">${step.done ? " (done)" : " (to do)"}</span></strong>
      <small>${escapeHtml(hint)}</small>
    </div>
    <button type="button" class="${buttonClass}" data-checklist-step="${escapeAttribute(step.id)}">${step.done ? "" : `${svgIcon(copy.icon)} `}${escapeHtml(step.done ? copy.doneAction : copy.action)}</button>
  </li>`;
}

function renderChecklist() {
  const card = $("checklistCard");
  // A 1-on-1 is locked to its two people, so there is no one left to invite.
  const steps = checklistSteps({ state: session.state, member: me(), sourcesCount: calendarSources.length, slug: session.slug })
    .filter((step) => step.id !== "invite" || groupKind() !== "pair");
  // Setting the group up is the organiser's job, not a guest's.
  const visible = ui.workspaceLoaded && !session.guest && !checklistDismissed && showChecklist(session.slug, steps);
  card.hidden = !visible;
  if (!visible) return;

  const doneCount = steps.filter((step) => step.done).length;
  $("checklistCount").textContent = `${doneCount} of ${steps.length} done`;
  $("checklistMeter").style.transform = `scaleX(${doneCount / steps.length})`;

  const markup = steps.map(checklistStepMarkup).join("");
  if (markup !== checklistMarkup) {
    checklistMarkup = markup;
    $("checklistSteps").innerHTML = markup;
    // A step that just flipped to done gets a small pop, once.
    for (const step of steps) {
      if (step.done && checklistDone[step.id] === false) {
        $("checklistSteps").querySelector(`[data-step="${step.id}"]`)?.classList.add("just-done");
      }
    }
  }
  checklistDone = Object.fromEntries(steps.map((step) => [step.id, step.done]));
}

function dismissChecklist() {
  checklistDismissed = true;
  writeChecklistDismissed();
  const card = $("checklistCard");
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  card.classList.add("is-leaving");
  window.setTimeout(() => {
    card.classList.remove("is-leaving");
    renderChecklist();
  }, still ? 0 : 240);
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);
}

const escapeAttribute = escapeHtml;

/* ------------------------------------------------------- availability edits */

/**
 * Makes the displayed week editable: the recurring "usual week" is copied into
 * dated blocks once, so editing this week never rewrites every other week.
 */
function materializeMyWeek(draft, week) {
  const member = draft.members.find((entry) => entry.id === memberId);
  if (!member) return null;
  const from = week[0].date;
  const to = addDays(week[week.length - 1].date, 1);
  const lastDay = week[week.length - 1].date;
  const covered = member.coverage
    && new Date(`${member.coverage.from}T00:00:00`) <= from
    && new Date(`${member.coverage.to}T00:00:00`) >= lastDay;

  if (!covered) {
    const materialized = materializeWeek(member, week);
    member.busy = replaceBusyRange(member.busy, materialized, { source: "manual", from, to });
  }
  member.coverage = widenCoverage(member.coverage, from, lastDay);
  return member;
}

function applyPaint(cellsToPaint, busy) {
  const week = currentWeek();
  return mutate(
    (draft) => {
      const member = materializeMyWeek(draft, week);
      if (!member) return;
      for (const { iso, hour } of cellsToPaint) {
        const day = new Date(`${iso}T00:00:00`);
        const { start, end } = slotRange(day, hour);
        // Drop anything overlapping the slot, then re-add it when marking busy.
        member.busy = member.busy.filter((block) => !(new Date(block.start) < end && start < new Date(block.end)));
        if (busy) member.busy.push({ start: start.toISOString(), end: end.toISOString(), source: "manual" });
      }
      member.updatedAt = new Date().toISOString();
    },
    { note: `${displayName()} updated their times` }
  );
}

function slotFromEvent(event) {
  const element = document.elementFromPoint(event.clientX, event.clientY);
  const slot = element?.closest?.(".slot");
  return slot && $("calendarGrid").contains(slot) ? slot : null;
}

function beginPaint(slot) {
  const busy = !slot.classList.contains("mine-busy");
  ui.paint = { busy, cells: new Map() };
  extendPaint(slot);
}

function extendPaint(slot) {
  if (!ui.paint) return;
  const key = `${slot.dataset.iso}:${slot.dataset.hour}`;
  if (ui.paint.cells.has(key)) return;
  ui.paint.cells.set(key, { iso: slot.dataset.iso, hour: Number(slot.dataset.hour) });
  slot.classList.toggle("mine-busy", ui.paint.busy);
  slot.classList.toggle("mine-free", !ui.paint.busy);
  slot.classList.remove("unknown");
}

function commitPaint() {
  if (!ui.paint) return;
  const { busy, cells } = ui.paint;
  ui.paint = null;
  if (!cells.size) return;
  applyPaint([...cells.values()], busy);
}

/* --------------------------------------------------------- calendar sync */

function saveSources() {
  writeJson(STORAGE.sources, calendarSources);
  renderSources();
  renderChecklist();
}

function renderSources() {
  const container = $("calendarSources");
  if (!calendarSources.length) {
    container.innerHTML = '<p class="form-hint">No calendar links yet. Busy times you paint by hand stay as they are.</p>';
    return;
  }
  container.innerHTML = calendarSources
    .map(
      (source, index) => `<div class="source-row">
        <div><strong>${escapeHtml(source.label || source.url)}</strong><small>${source.syncedAt ? `Synced ${escapeHtml(formatRelative(source.syncedAt))} · ${source.blocks || 0} busy block${source.blocks === 1 ? "" : "s"}` : "Not synced yet"}</small></div>
        <button type="button" data-remove-source="${index}" aria-label="Remove this calendar link">${svgIcon("x")}</button>
      </div>`
    )
    .join("");
}

function syncRange() {
  const from = startOfWeek(new Date(), settings().weekStartsOn);
  return { from, to: addDays(from, SYNC_WEEKS * 7) };
}

function sourceKind(sourceKey) {
  return sourceKey === "google" ? "google" : "ics";
}

/** Every imported event from every connected calendar, names included. */
function allMyEvents() {
  return dedupeEvents(Object.values(myEvents).flatMap((entry) => entry?.events || []));
}

function saveMyEvents() {
  writeJson(STORAGE.myEvents, myEvents);
}

/** Whether an event's name may be written into this group's shared planner. */
function groupSeesTitle(title) {
  return session.state.privacy === "details" && showsTitle(sharing, sharing.groups, title);
}

/**
 * Remembers one calendar's events on this device, then saves the busy times
 * to the group. Returns { count, changed }; when nothing changed nothing is
 * saved, so an automatic refresh never touches the shared workspace or its
 * activity feed.
 */
async function storeImportedBlocks(events, sourceKey, range, { quiet = false } = {}) {
  const cleaned = events
    .map((event) => ({
      start: new Date(event.start),
      end: new Date(event.end),
      ...(event.allDay ? { allDay: true } : {}),
      ...(event.title ? { title: String(event.title).slice(0, 120) } : {}),
      ...(event.location ? { location: String(event.location).slice(0, 120) } : {}),
    }))
    .filter((event) => !Number.isNaN(event.start.getTime()) && !Number.isNaN(event.end.getTime()) && event.end > event.start);

  myEvents[sourceKey] = {
    from: range.from.toISOString(),
    to: range.to.toISOString(),
    events: cleaned.map((event) => ({ ...event, start: event.start.toISOString(), end: event.end.toISOString() })),
  };
  saveMyEvents();
  schedulePublish();
  renderMyCalendar();
  const changed = await publishKindToGroup(sourceKind(sourceKey), range, { quiet });
  return { count: cleaned.length, changed };
}

/**
 * Writes the busy times from every calendar of one kind into my row. All of
 * them go together, so refreshing one calendar link never wipes another's.
 */
async function publishKindToGroup(kind, range, { quiet = false } = {}) {
  await refreshHiddenKeys();
  const blocks = Object.entries(myEvents)
    .filter(([key]) => sourceKind(key) === kind)
    .flatMap(([, entry]) => entry?.events || [])
    // Private events never reach the group, not even as busy time.
    .filter((event) => !isHidden(hiddenKeys, event.title))
    .map((event) => ({
      start: new Date(event.start),
      end: new Date(event.end),
      ...(groupSeesTitle(event.title) ? { title: event.title, ...(event.location ? { location: event.location } : {}) } : {}),
    }));

  const mine = me();
  if (mine) {
    const nextBusy = normalizeWorkspaceState({
      members: [{ ...mine, busy: replaceBusyRange(mine.busy, blocks, { source: kind, from: range.from, to: range.to }) }],
    }).members[0].busy;
    const nextCoverage = widenCoverage(mine.coverage, range.from, addDays(range.to, -1));
    const coverageSame = mine.coverage && mine.coverage.from === nextCoverage.from && mine.coverage.to === nextCoverage.to;
    if (coverageSame && sameBusy(mine.busy, nextBusy)) return false;
  }

  await mutate(
    (draft) => {
      const member = draft.members.find((entry) => entry.id === memberId);
      if (!member) return;
      member.busy = replaceBusyRange(member.busy, blocks, { source: kind, from: range.from, to: range.to });
      member.coverage = widenCoverage(member.coverage, range.from, addDays(range.to, -1));
      member.updatedAt = new Date().toISOString();
    },
    quiet ? undefined : { note: `${displayName()} synced a calendar` }
  );
  return true;
}

/** Re-applies the group rules to what's already imported, after a setting changes. */
async function republishToGroup() {
  const range = syncRange();
  const kinds = new Set(Object.keys(myEvents).map(sourceKind));
  for (const kind of kinds) await publishKindToGroup(kind, range, { quiet: true });
}

/** Remembers how a saved ICS link went, and shares "not connected" with the group if it stopped. */
function noteIcsSync(url, ok, problem = "") {
  const source = calendarSources.find((entry) => entry.type === "ics" && entry.url === url);
  if (source) {
    const now = new Date().toISOString();
    if (ok) source.syncedAt = now;
    else {
      source.failedAt = now;
      source.problem = problem;
    }
    saveSources();
  }
  publishCalendarCheck();
}

/** A random id for this browser, kept in local storage; never shown to the group. */
function thisDeviceId() {
  let id = window.localStorage.getItem("gatherly-device-id");
  if (!id) {
    id = globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
    window.localStorage.setItem("gatherly-device-id", id);
  }
  return id;
}

/** Writes this person's calendar check onto their row, only when it changed. */
async function publishCalendarCheck() {
  const mine = me();
  if (!mine || session.guest) return;
  const device = thisDeviceId();
  const next = calendarCheckFor(calendarSources, device);
  // Only the device that wrote a "not connected" check clears it: another device without that calendar must not.
  if (!next && mine.calendarCheck && mine.calendarCheck.deviceId && mine.calendarCheck.deviceId !== device) return;
  if (JSON.stringify(mine.calendarCheck || null) === JSON.stringify(next)) return;
  await mutate((draft) => {
    const member = draft.members.find((entry) => entry.id === memberId);
    if (!member) return;
    if (next) member.calendarCheck = next;
    else delete member.calendarCheck;
  });
}

async function importIcs(url, { silent = false, quiet = false } = {}) {
  const range = syncRange();
  let response;
  try {
    response = await fetch("/api/calendar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        url,
        from: range.from.toISOString(),
        to: range.to.toISOString(),
        // Names come back to this browser only; what the group and friends
        // see is filtered before anything is saved.
        details: true,
      }),
    });
  } catch {
    response = null;
  }
  const payload = response ? await response.json().catch(() => ({})) : {};
  if (!response?.ok) {
    const problem = payload.error || "Could not reach that calendar link.";
    noteIcsSync(url, false, problem);
    if (!silent) showToast(problem);
    return null;
  }
  const { count, changed } = await storeImportedBlocks(payload.blocks || [], `ics:${url}`, range, { quiet });
  noteIcsSync(url, true);
  if (!silent) showToast(count ? `Imported ${count} busy block${count === 1 ? "" : "s"}.` : "That calendar has no events in the next four weeks.");
  importIcs.lastChanged = changed;
  return count;
}

/** Remembers how the last Google sync went, so Calendar links can say so instead of failing quietly. */
function noteGoogleSync(ok, problem = "") {
  const health = readJson(STORAGE.googleHealth, {});
  const now = new Date().toISOString();
  writeJson(STORAGE.googleHealth, ok ? { okAt: now } : { ...health, failedAt: now, problem });
  const source = calendarSources.find((entry) => entry.type === "google");
  if (source && !ok) {
    source.failedAt = now;
    source.problem = problem;
    saveSources();
  }
  renderGoogleState();
  publishCalendarCheck();
}

async function syncGoogle({ silent = false, quiet = false } = {}) {
  const token = googleToken();
  if (!token && !googleServer.connected) {
    if (!silent) showToast("Connect Google Calendar first.");
    return null;
  }
  const range = syncRange();
  const params = new URLSearchParams({
    timeMin: range.from.toISOString(),
    timeMax: range.to.toISOString(),
    singleEvents: "true",
    orderBy: "startTime",
    maxResults: "2500",
  });
  let payload;
  try {
    // The browser's hour-long token when there is one; otherwise the server,
    // which renews access by itself (see api/google.js).
    const response = token
      ? await fetch(`https://www.googleapis.com/calendar/v3/calendars/primary/events?${params}`, { headers: { Authorization: `Bearer ${token}` } })
      : await googleApi("GET", { from: range.from.toISOString(), to: range.to.toISOString() });
    if (!token && !response.ok) {
      // Only a server answer that says so means Google itself let go; a lapsed
      // Waddle sign-in or a Google hiccup keeps the stored connection.
      const answer = await response.json().catch(() => ({}));
      if (!answer.reconnect) {
        const problem = response.status === 401 ? "Sign in to Waddle again to keep Google syncing." : answer.error || "Could not reach Google Calendar.";
        noteGoogleSync(false, problem);
        if (!silent) showToast(problem);
        return null;
      }
      googleServer.connected = false;
      noteGoogleSync(false, answer.error || "Google stopped sharing your calendar. Tap Connect again.");
      if (!silent) showToast(answer.error || "Google stopped sharing your calendar. Tap Connect again.");
      return null;
    }
    if (response.status === 401 || response.status === 403) {
      if (token) clearGoogleToken();
      else googleServer.connected = false;
      renderGoogleState();
      if (!silent) {
        showToast(token && googleServer.connected
          ? "Refreshing Google access…"
          : googleServer.configured
            ? "Google stopped sharing your calendar. Tap Connect again."
            : "Google calendar access ran out (Google allows about an hour). Tap Connect again, or add your secret iCal address for nonstop syncing.");
      }
      // The browser token ran out but the server can still renew: try once more that way.
      if (token && googleServer.connected) return syncGoogle({ silent, quiet });
      noteGoogleSync(false, "Google stopped sharing your calendar. Tap Connect again.");
      return null;
    }
    if (!response.ok) throw new Error(String(response.status));
    payload = await response.json();
  } catch {
    noteGoogleSync(false, "Could not reach Google Calendar.");
    if (!silent) showToast("Could not reach Google Calendar.");
    return null;
  }

  const blocks = (payload.items || [])
    .filter((item) => item.status !== "cancelled" && item.transparency !== "transparent")
    .map((item) => ({
      start: item.start?.dateTime || (item.start?.date ? `${item.start.date}T00:00:00` : null),
      end: item.end?.dateTime || (item.end?.date ? `${item.end.date}T00:00:00` : null),
      title: item.summary,
      location: item.location,
      allDay: Boolean(item.start?.date && !item.start?.dateTime),
    }))
    .filter((block) => block.start && block.end);

  const { count, changed } = await storeImportedBlocks(blocks, "google", range, { quiet });
  syncGoogle.lastChanged = changed;
  noteGoogleSync(true);
  const source = calendarSources.find((entry) => entry.type === "google");
  if (source) {
    source.syncedAt = new Date().toISOString();
    source.blocks = count;
    saveSources();
    publishCalendarCheck();
  }
  if (!silent) showToast(count ? `Google Calendar synced: ${count} busy block${count === 1 ? "" : "s"}.` : "No Google events in the next four weeks.");
  return count;
}

function googleConnected() {
  return Boolean(googleToken()) || googleServer.connected;
}

function renderGoogleState() {
  const connected = googleConnected();
  const button = $("googleCalendarButton");
  button.textContent = connected ? "Synced" : "Connect";
  button.classList.toggle("connected", connected);
  const health = readJson(STORAGE.googleHealth, {});
  const failedLast = health.failedAt && (!health.okAt || health.failedAt > health.okAt);
  const lastSync = health.okAt ? ` Last synced ${formatRelative(health.okAt)}.` : "";
  const state = $("googleCalendarState");
  state.textContent = connected
    ? failedLast
      ? `Last sync didn't work (${formatRelative(health.failedAt)}): ${health.problem}${lastSync}`
      : googleServer.connected
        ? `Connected. Keeps syncing on its own while you use Waddle, on any device you sign in on.${lastSync}`
        : `Connected. Google only allows about an hour at a time, then you'll be asked to connect again. For syncing that never stops, add your calendar's secret iCal address below.${lastSync}`
    : failedLast
      ? `Disconnected ${formatRelative(health.failedAt)}: ${health.problem}`
      : "Sync busy times and show schedule overlaps.";
  state.classList.toggle("is-problem", Boolean(failedLast));
}

/* Automatic calendar refresh */

let autoSyncRunning = false;

/**
 * Re-imports every saved calendar that hasn't synced in the last half hour.
 * Runs when the app opens and whenever the tab comes back into view. Quiet:
 * no toasts for failures, no activity entries, and nothing is saved at all
 * when the calendar hasn't changed.
 */
async function autoSyncCalendars() {
  if (autoSyncRunning || !me()) return;
  autoSyncRunning = true;
  let changed = false;
  try {
    for (const source of calendarSources.filter((entry) => entry.type === "ics")) {
      if (!dueForSync(source.syncedAt)) continue;
      const count = await importIcs(source.url, { silent: true, quiet: true });
      if (count === null) continue;
      source.syncedAt = new Date().toISOString();
      source.blocks = count;
      changed = changed || importIcs.lastChanged;
    }
    const google = calendarSources.find((entry) => entry.type === "google");
    if (googleConnected() && dueForSync(google?.syncedAt)) {
      const count = await syncGoogle({ silent: true, quiet: true });
      if (count !== null) changed = changed || syncGoogle.lastChanged;
    }
    saveSources();
    await publishCalendarCheck();
    if (changed) showToast("Your calendar was refreshed.");
  } finally {
    autoSyncRunning = false;
  }
}

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") autoSyncCalendars();
});

/* Groups */

const groupsState = { remote: [], hangouts: [] };

function localGroups() {
  return readJson(STORAGE.groups, []);
}

function groupUrl(slug) {
  const url = new URL(window.location.href);
  url.search = slug === "weekend-crew" ? "" : `?w=${encodeURIComponent(slug)}`;
  url.hash = "";
  return url.toString();
}

/** Adds the open group to this browser's list, under its current name. */
function recordVisit() {
  writeJson(STORAGE.groups, rememberGroup(localGroups(), { slug: session.slug, name: session.state.name }));
}

async function loadRemoteGroups() {
  const token = await accessToken();
  if (!token) {
    groupsState.remote = [];
    groupsState.hangouts = [];
    return;
  }
  try {
    const response = await fetch("/api/groups", { headers: { Authorization: `Bearer ${token}` } });
    if (!response.ok) return;
    const payload = await response.json();
    groupsState.remote = Array.isArray(payload.groups) ? payload.groups : [];
    groupsState.hangouts = Array.isArray(payload.hangouts) ? payload.hangouts : [];
  } catch {
    /* Offline: the local list still works. */
  }
}

function renderGroups() {
  const groups = mergeGroups(localGroups(), groupsState.remote);
  $("groupList").innerHTML = groups.length
    ? groups
        .map((group) => {
          const current = group.slug === session.slug;
          const name = group.slug === session.slug ? session.state.name : group.name;
          return `<a class="group-row${current ? " current" : ""}" href="${escapeAttribute(groupUrl(group.slug))}">
            <span class="group-mark">${escapeHtml(initialsFor(name || group.slug))}</span>
            <div><strong>${escapeHtml(name || group.slug)}</strong><small>${escapeHtml(group.onAccount ? "On your account" : "On this device")} · ${escapeHtml(formatRelative(group.at))}</small></div>
            <span class="group-actions">${current ? '<span class="group-current">CURRENT</span>' : ""}${
              !current && !group.onAccount ? `<button type="button" data-forget-group="${escapeAttribute(group.slug)}" aria-label="Remove ${escapeAttribute(name || group.slug)} from this list">${svgIcon("x")}</button>` : ""
            }</span>
          </a>`;
        })
        .join("")
    : '<p class="form-hint">No groups yet.</p>';
  $("groupsHint").textContent = ui.user
    ? "Groups you've joined while signed in follow you to every device."
    : "Groups you open on this device are listed here. Sign in to see them on your other devices too.";
}

async function openGroups() {
  renderGroups();
  openDialog(dialogs.groups);
  await loadRemoteGroups();
  renderGroups();
}

$("groupsButton").addEventListener("click", openGroups);
$("switchGroup").addEventListener("click", openGroups);

$("groupList").addEventListener("click", (event) => {
  const forget = event.target.closest("[data-forget-group]");
  if (!forget) return;
  event.preventDefault();
  writeJson(STORAGE.groups, forgetGroup(localGroups(), forget.dataset.forgetGroup));
  renderGroups();
});

$("newGroupForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const name = $("newGroupName").value.trim();
  if (!name) return;
  const slug = newGroupSlug(name);
  const kind = document.querySelector('input[name="newGroupKind"]:checked')?.value === "organization" ? "organization" : "friends";
  // The server names a new group after its link; carry the real name (and
  // kind) over so the first load can set it.
  rememberSetup(slug, { name, kind });
  window.location.href = groupUrl(slug);
});

function rememberSetup(slug, setup) {
  try {
    window.sessionStorage.setItem(STORAGE.pendingName(slug), JSON.stringify(setup));
  } catch {
    /* Without session storage the group keeps its link-derived name. */
  }
}

/** What was chosen when this group was created: { name, kind, friend, window }, once. */
function takeSetup() {
  try {
    const raw = window.sessionStorage.getItem(STORAGE.pendingName(session.slug));
    window.sessionStorage.removeItem(STORAGE.pendingName(session.slug));
    if (!raw) return null;
    try {
      const setup = JSON.parse(raw);
      if (setup && typeof setup === "object") return setup;
    } catch {
      /* Older pages stored just the name. */
    }
    return { name: raw };
  } catch {
    return null;
  }
}

/** Applies the name and kind typed when the group was created, and sets up a 1-on-1. */
async function applyPendingName() {
  const setup = takeSetup();
  if (!setup || session.needsSignIn) return;
  if (setup.friend) {
    await setUpPair(setup);
    return;
  }
  const kind = setup.kind === "organization" ? "organization" : "friends";
  if ((!setup.name || setup.name === session.state.name) && kind === groupKind()) return;
  await mutate((draft) => {
    if (setup.name) draft.name = setup.name;
    draft.kind = kind;
  }, { note: `${kind === "organization" ? "Organization" : "Group"} created: ${setup.name || session.state.name}` });
}

/* ------------------------------------------------------------- dialogs */

const dialogs = {
  privacy: $("privacyDialog"),
  calendar: $("calendarDialog"),
  account: $("accountDialog"),
  profile: $("profileDialog"),
  plan: $("tentativePlanDialog"),
  people: $("peopleDialog"),
  idea: $("ideaDialog"),
  settings: $("settingsDialog"),
  activity: $("activityDialog"),
  groups: $("groupsDialog"),
  sharing: $("sharingDialog"),
  friendCalendar: $("friendCalendarDialog"),
  friendProfile: $("friendProfileDialog"),
  friends: $("friendsDialog"),
  blocked: $("blockedDialog"),
};

const openDialog = (dialog) => {
  if (typeof dialog.showModal === "function") dialog.showModal();
  else dialog.setAttribute("open", "");
};

if (!("commandForElement" in HTMLButtonElement.prototype)) {
  import("https://esm.run/invokers-polyfill");
}

const bookingOwner = initBookingOwner({
  supabase: supabaseClient,
  user: () => ui.user,
  accessToken: () => accessToken(),
  displayName: () => displayName(),
  calendarLinks: () => calendarSources.map((source) => source.url).filter((url) => /^(https|webcal):\/\//i.test(String(url || ""))),
  calendarEvents: () => allMyEvents(),
  blockedEvents: (days) => {
    const from = new Date();
    from.setHours(0, 0, 0, 0);
    return blockedEvents(sharing.blocked, from, addDays(from, days + 2));
  },
  hasCalendars: () => calendarSources.length > 0 || allMyEvents().length > 0,
  googleOnServer: () => googleServer.configured && googleServer.connected,
  showToast: (message) => showToast(message),
  openDialog: (dialog) => openDialog(dialog),
  openAccount: () => openDialog(dialogs.account),
  svgIcon,
  escapeHtml: (value) => escapeHtml(value),
});

for (const button of document.querySelectorAll("[data-scroll]")) {
  button.addEventListener("click", () => $(button.dataset.scroll)?.scrollIntoView({ behavior: "smooth", block: "start" }));
}

/* ------------------------------------------------------------ wiring */

$("prevWeek").addEventListener("click", () => {
  ui.weekOffset -= 1;
  ui.dayIndex = null;
  ui.selectedWindow = null;
  ui.selectedSlot = null;
  render();
});
$("nextWeek").addEventListener("click", () => {
  ui.weekOffset += 1;
  ui.dayIndex = null;
  ui.selectedWindow = null;
  ui.selectedSlot = null;
  render();
});
$("thisWeek").addEventListener("click", () => {
  ui.weekOffset = 0;
  ui.dayIndex = null;
  ui.selectedWindow = null;
  render();
});

for (const tab of document.querySelectorAll(".view-tab")) {
  tab.addEventListener("click", () => {
    ui.view = tab.dataset.view;
    $("slotDetail").textContent = "";
    render();
  });
}

$("editOwnAvailability").addEventListener("click", () => {
  ui.view = "mine";
  render();
  $("availability").scrollIntoView({ behavior: "smooth", block: "start" });
});

$("checklistSteps").addEventListener("click", (event) => {
  const button = event.target.closest("[data-checklist-step]");
  if (button) CHECKLIST_STEPS[button.dataset.checklistStep]?.open();
});
$("dismissChecklist").addEventListener("click", dismissChecklist);

const grid = $("calendarGrid");

grid.addEventListener("pointerdown", (event) => {
  const slot = event.target.closest(".slot");
  if (!slot) return;
  if (ui.view === "mine") {
    event.preventDefault();
    beginPaint(slot);
  } else {
    selectSlot(slot);
  }
});

grid.addEventListener("pointermove", (event) => {
  if (!ui.paint) return;
  const slot = slotFromEvent(event);
  if (slot) extendPaint(slot);
});

window.addEventListener("pointerup", commitPaint);
window.addEventListener("pointercancel", commitPaint);

grid.addEventListener("mouseover", (event) => {
  const slot = event.target.closest(".slot");
  if (slot) describeSlotElement(slot);
});

grid.addEventListener("focusin", (event) => {
  const slot = event.target.closest(".slot");
  if (slot) describeSlotElement(slot);
});

grid.addEventListener("keydown", (event) => {
  const slot = event.target.closest(".slot");
  if (!slot) return;
  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    if (ui.view === "mine") {
      applyPaint([{ iso: slot.dataset.iso, hour: Number(slot.dataset.hour) }], !slot.classList.contains("mine-busy"));
    } else {
      selectSlot(slot);
    }
    return;
  }
  const moves = { ArrowLeft: -1, ArrowRight: 1 };
  const columns = visibleDays(currentWeek()).length;
  const jumps = { ArrowUp: -columns, ArrowDown: columns };
  const delta = moves[event.key] ?? jumps[event.key];
  if (delta === undefined) return;
  event.preventDefault();
  const slots = [...grid.querySelectorAll(".slot")];
  const next = slots[slots.indexOf(slot) + delta];
  next?.focus();
});

function selectSlot(slot) {
  ui.selectedSlot = { iso: slot.dataset.iso, hour: Number(slot.dataset.hour) };
  for (const element of grid.querySelectorAll(".slot.selected")) element.classList.remove("selected");
  slot.classList.add("selected");
  describeSlotElement(slot);

  const week = currentWeek();
  const day = week.find((entry) => entry.iso === slot.dataset.iso);
  if (day) {
    const { start } = slotRange(day.date, Number(slot.dataset.hour));
    const containing = windowsForWeek(week).find((window) => window.start <= start && start < window.end);
    ui.selectedWindow = containing ? containing.start.getTime() : ui.selectedWindow;
    renderGrid();
  }
}

function describeSlotElement(slot) {
  const week = currentWeek();
  const day = week.find((entry) => entry.iso === slot.dataset.iso);
  if (!day) return;
  const hour = Number(slot.dataset.hour);
  const mine = me();
  const cell = ui.view === "mine" ? classifySlot(mine ? [mine] : [], day.date, hour) : classifySlot(session.state.members, day.date, hour);
  $("slotDetail").textContent = describeSlot(day, { hour }, cell);
}

$("saveUsualWeek").addEventListener("click", async () => {
  const week = currentWeek();
  const mine = me();
  if (!mine) return;
  const blocks = materializeWeek(mine, week);
  if (!blocks.length) {
    showToast("Mark some busy time first, then save it as your usual week.");
    return;
  }
  await mutate(
    (draft) => {
      const member = draft.members.find((entry) => entry.id === memberId);
      if (!member) return;
      member.weekly = blocks.map((block) => {
        const start = new Date(block.start);
        const end = new Date(block.end);
        return {
          weekday: start.getDay(),
          start: `${String(start.getHours()).padStart(2, "0")}:${String(start.getMinutes()).padStart(2, "0")}`,
          end: `${String(end.getHours()).padStart(2, "0")}:${String(end.getMinutes()).padStart(2, "0")}`,
        };
      });
      member.updatedAt = new Date().toISOString();
    },
    { note: `${displayName()} saved a usual week` }
  );
  showToast("Saved. Weeks you have not edited now use this pattern.");
});

$("mineDetailsToggle").checked = showMineDetails();
$("mineDetailsToggle").dataset.ready = "1";
$("mineDetailsToggle").addEventListener("change", (event) => {
  try {
    window.localStorage.setItem(STORAGE.mineDetails, event.target.checked ? "1" : "0");
  } catch {
    /* Storage blocked: the switch still works until reload. */
  }
  renderGrid();
});

$("clearMyWeek").addEventListener("click", async () => {
  const week = currentWeek();
  await mutate(
    (draft) => {
      const member = draft.members.find((entry) => entry.id === memberId);
      if (!member) return;
      const from = week[0].date;
      const to = addDays(week[week.length - 1].date, 1);
      member.busy = replaceBusyRange(member.busy, [], { source: null, from, to });
      member.coverage = widenCoverage(member.coverage, from, week[week.length - 1].date);
      member.updatedAt = new Date().toISOString();
    },
    { note: `${displayName()} cleared a week` }
  );
  showToast("Shared — your group sees you as free all week.");
});

/* Sharing */

/** The link to share: the group, plus its invite code when there is a live one (anyone with it can join as a guest). */
function inviteCode() {
  if (session.guest) return guestPass()?.invite || null;
  const invite = session.state.invite;
  // A locked group (or a 1-on-1) takes no guests, so its link carries no code.
  if (session.state.settings.locked) return null;
  return invite && !invite.revoked ? invite.code : null;
}

/**
 * A link to this group. Shared links use /g/ (the group) or /p/ (its plan) so
 * they get a preview in chats, and carry the invite code when there is one.
 * `invite: false` gives the plain address, which needs an account or a pass
 * (used in calendar exports, which can end up in front of other people).
 */
/** Only the owner (or a demo group) can remove other people. Guests never can. */
function canRemoveMembers() {
  if (session.slug === DEMO_SLUG) return true;
  if (session.guest) return false;
  return !session.state.ownerId || session.state.ownerId === ui.user?.id;
}

function groupLink({ kind = "g", invite = true, plan = "" } = {}) {
  const origin = window.location.origin;
  if (session.slug === DEMO_SLUG) return `${origin}/`;
  if (!invite) return `${origin}/?w=${encodeURIComponent(session.slug)}${plan ? `#plan=${encodeURIComponent(plan)}` : ""}`;
  const code = inviteCode();
  const query = new URLSearchParams([...(code ? [["i", code]] : []), ...(kind === "p" && plan ? [["plan", plan]] : [])]).toString();
  return `${origin}/${kind}/${encodeURIComponent(session.slug)}${query ? `?${query}` : ""}`;
}

const inviteUrl = () => groupLink();

/**
 * Shares a link with the phone's share sheet where there is one, otherwise
 * copies it. Returns "shared", "cancelled" or "copied".
 */
async function shareLink({ url, title, text, copied }) {
  if (typeof navigator.share === "function") {
    try {
      await navigator.share({ title, text, url });
      return "shared";
    } catch (error) {
      if (error?.name === "AbortError") return "cancelled";
      // Not allowed here (no user gesture, an insecure page…): copy instead.
    }
  }
  if (await copyText(url)) showToast(`${copied} Link copied.`);
  else showToast(`${copied} Copy this link: ${url}`);
  return "copied";
}

function shareGroup() {
  return shareLink({
    url: groupLink(),
    title: `${session.state.name} on Waddle`,
    text: `Mark when you're free so we can find a time for ${session.state.name}.`,
    copied: "Group link ready.",
  });
}

function sharePlan() {
  const plan = currentPlan();
  if (!plan) return shareGroup();
  return shareLink({
    url: groupLink({ kind: "p", plan: plan.id }),
    title: `${plan.activity} · vote on a time`,
    text: `Vote on a time for ${plan.activity}.`,
    copied: "Plan link ready.",
  });
}

async function copyText(value) {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    // Clipboard access needs a secure context and permission; fall back to a
    // selection the person can copy by hand.
    const field = document.createElement("textarea");
    field.value = value;
    field.setAttribute("readonly", "");
    field.style.position = "fixed";
    field.style.opacity = "0";
    document.body.append(field);
    field.select();
    let copied = false;
    try {
      copied = document.execCommand("copy");
    } catch {
      copied = false;
    }
    field.remove();
    return copied;
  }
}

async function shareInvite(message) {
  const link = inviteUrl();
  if (await copyText(link)) showToast(`${message} Link copied.`);
  else showToast(`${message} Copy this link: ${link}`);
}

$("inviteButton").addEventListener("click", () => {
  $("inviteLink").value = inviteUrl();
  renderSavedPeople();
  openDialog(dialogs.people);
  shareInvite(inviteCode()
    ? "Anyone with this link can join with just their name and add their times."
    : "Anyone who signs in with this link can join and add their times.");
});

$("shareButton").addEventListener("click", shareGroup);
$("copyInviteLink").addEventListener("click", () => shareInvite("Invite link ready."));

// "Plan something" under the selected window: the plan form opens with that time already picked.
$("planButton").addEventListener("click", () => {
  const window = chosenWindow(currentWeek());
  if (!window) return;
  const length = settings().minWindowHours * 3600 * 1000;
  ui.pendingWindow = { start: window.start, end: new Date(Math.min(window.start.getTime() + length, window.end.getTime())) };
  openPlanDialog(null);
});

provide("addedToGoogle", () => {
  const plan = currentPlan();
  if (plan?.chosen) markAdded(plan, "google");
});

provide("downloadIcs", () => {
  const plan = currentPlan();
  const ics = plan && buildPlanIcs(plan, { slug: session.slug, url: groupLink({ invite: false }) });
  if (!ics) return;
  const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `${session.slug}-plan.ics`;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  markAdded(plan, "ics");
  showToast("Calendar file ready — open it to add the plan.");
});

/* Privacy */

$("privacyButton").addEventListener("click", () => openDialog(dialogs.privacy));

for (const option of document.querySelectorAll("#privacyDialog .privacy-option")) {
  option.addEventListener("click", () => {
    if (option.querySelector("input").disabled) return;
    for (const item of document.querySelectorAll("#privacyDialog .privacy-option")) item.classList.remove("active");
    option.classList.add("active");
    option.querySelector("input").checked = true;
  });
}

$("savePrivacy").addEventListener("click", async () => {
  const detailed = document.querySelector('input[name="privacy"]:checked').value === "details";
  if (detailed && groupKind() === "organization") {
    showToast("Organization groups only share free and busy. Change the group type in Settings first.");
    return;
  }
  await mutate(
    (draft) => {
      draft.privacy = detailed ? "details" : "busy";
      if (!detailed) {
        // Busy/free only is not just a display setting: drop the titles.
        for (const member of draft.members) {
          member.busy = member.busy.map(withoutTitle);
          member.weekly = member.weekly.map(withoutTitle);
        }
      }
    },
    { note: detailed ? "Event details are now shared" : "Sharing set to busy/free only" }
  );
  dialogs.privacy.close();
  if (detailed) await republishToGroup();
  showToast(detailed ? "This group can now see event names each person chooses to share." : "Only busy/free blocks are shared.");
});

/* Calendar links */

/** Guests are asked to sign in before anything that needs an account, like a calendar. */
function openSignInUpsell() {
  $("accountTitle").textContent = "Sign in to save and connect your calendar.";
  $("accountCopy").textContent = "You're in as a guest. Sign in and your times follow you to every device, your calendar can fill them in for you, and you can get reminders.";
  openDialog(dialogs.account);
}

$("guestSignIn").addEventListener("click", openSignInUpsell);

$("calendarButton").addEventListener("click", () => {
  if (session.guest) return openSignInUpsell();
  renderSources();
  renderGoogleState();
  openDialog(dialogs.calendar);
});

$("googleCalendarButton").addEventListener("click", async () => {
  if (googleConnected()) {
    await syncGoogle();
    renderGoogleState();
    return;
  }
  if (!supabaseClient) {
    showToast("Add the Supabase keys in app.js to connect Google Calendar.");
    return;
  }
  const { error } = await supabaseClient.auth.signInWithOAuth({
    provider: "google",
    options: {
      // ?calendar tells the page it's back from the consent screen, so it keeps the token and syncs.
      redirectTo: `${AUTH_CONFIG.redirectUrl}?calendar=1${session.slug === "weekend-crew" ? "" : `&w=${encodeURIComponent(session.slug)}`}`,
      scopes: GOOGLE_SCOPE,
      queryParams: { access_type: "offline", prompt: "consent" },
    },
  });
  if (error) showToast(`Google Calendar could not start: ${error.message}`);
});

$("icsForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const field = $("icsUrl");
  const url = field.value.trim();
  if (!url) {
    showToast("Paste a calendar link first.");
    return;
  }
  const button = $("icsSubmit");
  button.disabled = true;
  button.textContent = "Importing…";
  const count = await importIcs(url);
  button.disabled = false;
  button.textContent = "Import busy times";
  if (count === null) return;

  let host = url;
  try {
    host = new URL(url.replace(/^webcal:/i, "https:")).hostname;
  } catch {
    /* Keep the raw value as the label. */
  }
  const existing = calendarSources.find((source) => source.url === url);
  const record = existing || { type: "ics", url, label: host };
  record.syncedAt = new Date().toISOString();
  record.blocks = count;
  if (!existing) calendarSources.push(record);
  saveSources();
  field.value = "";
});

$("calendarSources").addEventListener("click", async (event) => {
  const button = event.target.closest("[data-remove-source]");
  if (!button) return;
  const index = Number(button.dataset.removeSource);
  const source = calendarSources[index];
  if (!source) return;
  button.disabled = true;
  let deviceOnly = source.type === "google" && !ui.user;
  if (source.type === "google" && ui.user) {
    try {
      const response = await googleApi("DELETE");
      const result = await response.json().catch(() => ({}));
      if (!response.ok || (result.deleted !== true && (googleServer.connected || googleServer.configured || !googleServer.known))) {
        throw new Error("Google disconnect was not confirmed.");
      }
      deviceOnly = result.deleted !== true;
      googleServer.connected = false;
      googleServer.known = true;
    } catch {
      button.disabled = false;
      showToast("Could not confirm Google disconnect. Try again when Waddle is online; your calendar is still connected.");
      return;
    }
  }
  const [removed] = calendarSources.splice(index, 1);
  saveSources();
  publishCalendarCheck();
  if (removed) {
    delete myEvents[removed.type === "google" ? "google" : `ics:${removed.url}`];
    if (removed.type === "google") {
      clearGoogleToken();
      googleServer.connected = false;
      window.localStorage.removeItem(STORAGE.googleHealth);
      renderGoogleState();
    }
    saveMyEvents();
    renderMyCalendar();
    schedulePublish();
    publishKindToGroup(removed.type === "google" ? "google" : "ics", syncRange(), { quiet: true });
  }
  showToast(removed?.type === "google"
    ? deviceOnly
      ? ui.user ? "Google Calendar removed from this device; no server connection was available." : "Google Calendar removed from this device. Sign in to disconnect any server connection."
      : "Google Calendar disconnected."
    : "Calendar link removed from this device.");
});

$("syncCalendarButton").addEventListener("click", async () => {
  if (session.guest) return openSignInUpsell();
  const icsSources = calendarSources.filter((source) => source.type === "ics");
  const hasGoogle = googleConnected();
  if (!icsSources.length && !hasGoogle) {
    renderSources();
    renderGoogleState();
    openDialog(dialogs.calendar);
    return;
  }
  const button = $("syncCalendarButton");
  button.disabled = true;
  button.innerHTML = `${svgIcon("sync")} Syncing…`;
  let total = 0;
  if (hasGoogle) total += (await syncGoogle({ silent: true })) || 0;
  for (const source of icsSources) {
    const count = await importIcs(source.url, { silent: true });
    if (count !== null) {
      source.syncedAt = new Date().toISOString();
      source.blocks = count;
      total += count;
    }
  }
  saveSources();
  button.disabled = false;
  button.innerHTML = `${svgIcon("sync")} Sync calendar`;
  showToast(`Synced ${total} busy block${total === 1 ? "" : "s"} for the next four weeks.`);
});

$("shareScheduleToggle").addEventListener("change", (event) => updateShareSchedule(event.target.checked));
$("profileShareSchedule").addEventListener("change", (event) => updateShareSchedule(event.target.checked));

async function updateShareSchedule(shared) {
  profile = { ...profile, shareSchedule: shared };
  writeJson(STORAGE.profile, profile);
  await mutate((draft) => {
    const member = draft.members.find((entry) => entry.id === memberId);
    if (member) {
      member.sharesSchedule = shared;
      member.updatedAt = new Date().toISOString();
    }
  });
  showToast(shared ? "Your groups can see when you're busy." : "Your times are hidden from your groups.");
}

/* Profile and account */

for (const button of [$("accountButton"), $("topAccountButton")]) {
  button.addEventListener("click", () => {
    setMenuOpen(false);
    $("profileDisplayName").value = profile.name || displayName();
    previewProfilePhoto(profile.photo);
    openDialog(dialogs.profile);
  });
}

$("openAccountFromProfile").addEventListener("click", () => {
  dialogs.profile.close();
  openDialog(dialogs.account);
});

function previewProfilePhoto(value) {
  const photo = safeImageUrl(value);
  $("profilePhotoUrl").value = photo;
  $("profilePhotoPreview").style.backgroundImage = photo ? `url("${photo}")` : "";
  $("profilePhotoPreview").textContent = photo ? "" : initialsFor($("profileDisplayName").value || displayName());
  $("removeProfilePhoto").hidden = !photo;
}

async function photoFileToDataUrl(file) {
  const bitmap = await createImageBitmap(file);
  try {
    const crop = squareCrop(bitmap.width, bitmap.height);
    const canvas = document.createElement("canvas");
    canvas.width = crop.size;
    canvas.height = crop.size;
    canvas.getContext("2d").drawImage(bitmap, crop.sx, crop.sy, crop.side, crop.side, 0, 0, crop.size, crop.size);
    return canvas.toDataURL("image/jpeg", 0.82);
  } finally {
    bitmap.close?.();
  }
}

$("chooseProfilePhoto").addEventListener("click", () => $("profilePhotoFile").click());
$("takeProfilePhoto").addEventListener("click", () => $("profilePhotoCamera").click());

// Both the library and the camera input (phones only) feed the same checks.
async function profilePhotoChosen(event) {
  const [file] = event.target.files || [];
  event.target.value = "";
  if (!file) return;
  try {
    const dataUrl = await photoFileToDataUrl(file);
    if (!isSafeImageDataUrl(dataUrl)) throw new Error("too large");
    previewProfilePhoto(dataUrl);
  } catch {
    showToast("That photo couldn’t be read. Try a JPEG or PNG.");
  }
}

$("profilePhotoFile").addEventListener("change", profilePhotoChosen);
$("profilePhotoCamera").addEventListener("change", profilePhotoChosen);

$("removeProfilePhoto").addEventListener("click", () => previewProfilePhoto(""));

$("profileForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const name = $("profileDisplayName").value.trim();
  profile = {
    ...profile,
    name,
    photo: $("profilePhotoUrl").value.trim(),
    shareSchedule: $("profileShareSchedule").checked,
  };
  writeJson(STORAGE.profile, profile);

  await mutate(
    (draft) => {
      const member = draft.members.find((entry) => entry.id === memberId);
      if (!member) return;
      member.name = name || member.name;
      member.initials = initialsFor(name || member.name);
      member.sharesSchedule = profile.shareSchedule;
      member.updatedAt = new Date().toISOString();
    },
    { note: `${name || "Someone"} updated their profile` }
  );

  if (supabaseClient && ui.user) {
    const { error } = await supabaseClient.from("profiles").upsert({
      id: ui.user.id,
      display_name: name || displayName(),
      photo_url: profile.photo || null,
      share_schedule: profile.shareSchedule,
      updated_at: new Date().toISOString(),
    });
    if (error) showToast("Profile saved. Run supabase/schema.sql to sync it to your account.");
  }
  dialogs.profile.close();
  showToast("Profile saved.");
});

$("googleSignInButton").addEventListener("click", async () => {
  if (!supabaseClient) {
    $("authNote").textContent = "Add your Supabase URL and publishable key to AUTH_CONFIG in app.js, then follow DEPLOY.md.";
    showToast("Google sign-in needs provider credentials first.");
    return;
  }
  const { error } = await supabaseClient.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${AUTH_CONFIG.redirectUrl}${session.slug === "weekend-crew" ? "" : `?w=${encodeURIComponent(session.slug)}`}` },
  });
  if (error) {
    $("authNote").textContent = `Google sign-in could not start: ${error.message}`;
    showToast("Google sign-in could not start.");
  }
});

$("gateSignIn").addEventListener("click", () => $("googleSignInButton").click());
$("gatePhone").addEventListener("click", () => {
  if (!AUTH_CONFIG.phoneSignInEnabled) return;
  openDialog(dialogs.account);
  $("phoneNumber").focus();
});

/* Signing in with a phone number: Supabase texts a one-time code. */

const phoneLogin = { phone: "", busy: false };

function phoneAuthError(error) {
  const message = String(error?.message || "");
  if (/provider|disabled|not enabled|unsupported|sms/i.test(message)) return "Phone sign-in isn't switched on for Waddle yet. Use Google for now.";
  if (/expired|invalid|token/i.test(message)) return "That code didn't work. Check it, or send a new one.";
  if (/rate|too many|seconds/i.test(message)) return "Too many tries. Wait a minute, then send a new code.";
  return "That didn't go through. Try again in a moment.";
}

$("phoneSignInForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!AUTH_CONFIG.phoneSignInEnabled) return;
  if (phoneLogin.busy) return;
  if (!supabaseClient) {
    showToast("Phone sign-in needs the Supabase keys first.");
    return;
  }
  const phone = normalizePhone($("phoneNumber").value);
  if (!phone) {
    showToast("That doesn't look like a phone number. Outside North America, start with + and your country code.");
    return;
  }
  phoneLogin.busy = true;
  $("phoneSendCode").disabled = true;
  const { error } = await supabaseClient.auth.signInWithOtp({ phone });
  phoneLogin.busy = false;
  $("phoneSendCode").disabled = false;
  if (error) {
    $("phoneHint").textContent = phoneAuthError(error);
    showToast(phoneAuthError(error));
    return;
  }
  phoneLogin.phone = phone;
  $("phoneCodeRow").hidden = false;
  $("phoneSendCode").textContent = "Send again";
  $("phoneHint").textContent = `We texted a code to ${formatPhone(phone)}. It works for a few minutes.`;
  $("phoneCode").focus();
});

async function verifyPhoneCode() {
  if (phoneLogin.busy || !supabaseClient || !phoneLogin.phone) return;
  const token = $("phoneCode").value.replace(/\D/g, "");
  if (token.length < 6) {
    showToast("Enter the 6-digit code from the text.");
    return;
  }
  phoneLogin.busy = true;
  $("phoneVerify").disabled = true;
  const { error } = await supabaseClient.auth.verifyOtp({ phone: phoneLogin.phone, token, type: "sms" });
  phoneLogin.busy = false;
  $("phoneVerify").disabled = false;
  if (error) {
    showToast(phoneAuthError(error));
    return;
  }
  // onAuthStateChange takes it from here, like any other sign-in.
  $("phoneCode").value = "";
  $("phoneCodeRow").hidden = true;
  $("phoneSendCode").textContent = "Text me a code";
  phoneLogin.phone = "";
  dialogs.account.close();
  showToast("Signed in.");
}

$("phoneVerify").addEventListener("click", verifyPhoneCode);
$("phoneCode").addEventListener("keydown", (event) => {
  if (event.key !== "Enter") return;
  event.preventDefault();
  verifyPhoneCode();
});

$("joinAsMember").addEventListener("click", joinAsMember);
$("joinAsGuestInstead").addEventListener("click", () => {
  session.guestChoice = true;
  renderSignInGate();
  $("guestName").focus();
});

$("guestJoinForm").addEventListener("submit", singleFlight(async (event) => {
  event.preventDefault();
  const name = $("guestName").value.replace(/\s+/g, " ").trim();
  if (!name) return;
  const button = $("guestJoinForm").querySelector("button[type=submit]");
  button.disabled = true;
  await joinAsGuest(name);
  button.disabled = false;
}, () => "submit"));

$("claimManagerButton").addEventListener("click", async () => {
  const pass = guestPass();
  const token = await accessToken();
  if (!token || !pass?.token) return;
  const button = $("claimManagerButton");
  button.disabled = true;
  try {
    const response = await fetch(`/api/workspace?slug=${encodeURIComponent(session.slug)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ action: "manager-claim", invite: pass.invite, token: pass.token }),
    });
    const answer = await response.json().catch(() => ({}));
    if (!response.ok || !answer.state) throw new Error(answer.error || "Could not manage this group.");
    session.state = normalizeWorkspaceState(answer.state);
    session.rev = answer.rev;
    session.guest = null;
    saveGuestPass(null);
    writeJson(STORAGE.cache(session.slug), session.state);
    render();
    showToast("You can manage this group now.");
  } catch (error) {
    showToast(error?.message || "Could not manage this group.");
  } finally {
    button.disabled = false;
  }
});

$("signOutButton").addEventListener("click", async () => {
  if (!supabaseClient) return;
  await supabaseClient.auth.signOut();
  clearGoogleToken();
  window.localStorage.removeItem(STORAGE.googleHealth);
  renderGoogleState();
  showToast("Signed out on this device.");
});

$("createLifeBoardToken").addEventListener("click", async () => {
  const button = $("createLifeBoardToken");
  button.disabled = true;
  try {
    const token = await accessToken();
    if (!token) throw new Error("Sign in to create the link.");
    const response = await fetch("/api/integration", {
      method: "POST", headers: { Authorization: "Bearer " + token },
    });
    const answer = await response.json().catch(() => ({}));
    if (!response.ok || !answer.token) throw new Error(answer.error || "Could not create the link.");
    $("lifeBoardToken").value = answer.token;
    $("lifeBoardTokenOutput").hidden = false;
    $("lifeBoardToken").focus();
    $("lifeBoardToken").select();
    showToast("LifeBoard link created. Copy it now.");
  } catch (error) {
    showToast(error?.message || "Could not create the link.");
  } finally {
    button.disabled = false;
  }
});

$("revokeLifeBoardToken").addEventListener("click", async () => {
  const button = $("revokeLifeBoardToken");
  button.disabled = true;
  try {
    const token = await accessToken();
    if (!token) throw new Error("Sign in to revoke the link.");
    const response = await fetch("/api/integration", {
      method: "DELETE", headers: { Authorization: "Bearer " + token },
    });
    const answer = await response.json().catch(() => ({}));
    if (!response.ok || answer.revoked !== true) throw new Error(answer.error || "Could not revoke the link.");
    $("lifeBoardToken").value = "";
    $("lifeBoardTokenOutput").hidden = true;
    showToast("LifeBoard link revoked.");
  } catch (error) {
    showToast(error?.message || "Could not revoke the link.");
  } finally {
    button.disabled = false;
  }
});

$("accountDialog").addEventListener("close", () => {
  $("lifeBoardToken").value = "";
  $("lifeBoardTokenOutput").hidden = true;
});

$("deleteAccountButton").addEventListener("click", async () => {
  if (!supabaseClient || !ui.user) return;
  if (window.prompt("Delete your Waddle account and linked live records? Shared plans and other people's content may remain. Type DELETE to continue.") !== "DELETE") return;
  const button = $("deleteAccountButton");
  button.disabled = true;
  try {
    const token = await accessToken();
    if (!token) throw new Error("Sign in again before deleting your account.");
    const response = await fetch("/api/account", { method: "DELETE", headers: { Authorization: `Bearer ${token}` } });
    const answer = await response.json().catch(() => ({}));
    if (!response.ok || answer.deleted !== true) throw new Error(answer.error || "Account deletion did not finish. Try again.");
    await supabaseClient.auth.signOut({ scope: "local" }).catch(() => {});
    clearGoogleToken();
    // Cached group, calendar and guest data belong to the old account. Also
    // clear this project's local Supabase session if signOut could not do so.
    const projectRef = new URL(AUTH_CONFIG.supabaseUrl).hostname.split(".")[0];
    for (const storage of [window.localStorage, window.sessionStorage]) {
      for (let index = storage.length - 1; index >= 0; index -= 1) {
        const key = storage.key(index);
        if (key?.startsWith("gatherly-") || key === `sb-${projectRef}-auth-token`) storage.removeItem(key);
      }
    }
    window.location.assign("/");
  } catch (error) {
    showToast(error?.message || "Account deletion did not finish. Try again.");
    button.disabled = false;
  }
});

function renderAccount(user) {
  ui.user = user || null;
  bookingOwner?.reload();
  const signedIn = Boolean(user);
  const viaPhone = Boolean(user && !user.email && user.phone);
  const name = user?.user_metadata?.full_name || user?.user_metadata?.name || user?.email || (user?.phone ? formatPhone(user.phone) : "Google account");
  $("accountStatus").textContent = signedIn ? "Signed in" : "Not signed in";
  $("accountStatusDetail").textContent = signedIn ? `${name} connected` : session.needsSignIn ? "Sign in to open this group." : "Your local planner session is active.";
  $("accountStatusDot").style.background = signedIn ? "#64cf8b" : "#aaa7b5";
  $("googleSignInButton").hidden = signedIn;
  $("signupHint").hidden = signedIn;
  $("phoneSignInForm").hidden = !AUTH_CONFIG.phoneSignInEnabled || signedIn;
  $("signOutButton").hidden = !signedIn;
  $("deleteAccountArea").hidden = !signedIn;
  $("lifeBoardTokenArea").hidden = !signedIn;
  $("accountCopy").textContent = signedIn
    ? "Your availability follows this account between devices."
    : "Sign in or create a free account to keep your groups and availability wherever you plan.";
  $("authNote").textContent = signedIn
    ? viaPhone
      ? "Signed in with your phone number. Friends can find you by it."
      : "Signed in with Google. Calendar access is only requested when you connect a calendar."
    : AUTH_CONFIG.phoneSignInEnabled
      ? "Signing in with Google or your phone number keeps your name, friends and availability with you on every device."
      : "Signing in with Google keeps your name, friends and availability with you on every device.";
  renderChrome();
}

/* Plans: a set time, or tentative (the group votes on when) */

const pad2 = (value) => String(value).padStart(2, "0");
const dateInputValue = (date) => `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
const timeInputValue = (date) => `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;

/** Shows the fields for "Pick the time" or "Tentative", and only requires the ones in view. */
function setPlanMode(mode) {
  const set = mode === "set";
  const radio = document.querySelector(`input[name="mode"][value="${set ? "set" : "tentative"}"]`);
  if (radio) radio.checked = true;
  $("planSetFields").hidden = !set;
  $("planTentativeFields").hidden = set;
  for (const id of ["planDate", "planFrom", "planTo"]) $(id).required = set;
  const isRange = !set && document.querySelector('input[name="timing"]:checked')?.value === "range";
  $("planStart").required = isRange;
  $("planEnd").required = isRange;
  $("planSubmit").textContent = set ? "Make plan" : "Save tentative plan";
}

for (const input of document.querySelectorAll('input[name="mode"]')) {
  input.addEventListener("change", () => setPlanMode(input.value));
}

/** The plan form: `plan` to edit one, or null for a new plan. Returns false when there's no room for another. */
function openPlanDialog(plan) {
  if (!plan && (session.state.plans || []).length >= LIMITS.plans) {
    showToast(`This group has ${LIMITS.plans} plans going. Remove one you're done with first.`);
    return false;
  }
  ui.editingPlanId = plan?.id || null;
  const audience = $("planAudience");
  audience.innerHTML = [session.state.name, ...session.state.members.map((member) => member.name)]
    .map((name) => `<option${plan?.audience === name ? " selected" : ""}>${escapeHtml(name)}</option>`)
    .join("");
  $("planActivity").value = plan?.activity || "";
  $("planLocation").value = plan?.location || "";
  const timing = document.querySelector(`input[name="timing"][value="${plan?.timing || "week"}"]`);
  if (timing) timing.checked = true;
  $("planStart").value = plan?.start || "";
  $("planEnd").value = plan?.end || "";
  $("planDecideBy").value = plan?.decideBy || "";
  $("planQuorum").value = plan?.quorum || "";
  $("dateRangeFields").hidden = plan?.timing !== "range";
  $("planWhen").hidden = true;
  $("planDialogEyebrow").textContent = plan ? "EDIT PLAN" : "NEW PLAN";
  // A picked window, or the plan's own time, fills the fields; a new plan starts at tomorrow evening.
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  tomorrow.setHours(18, 0, 0, 0);
  const start = ui.pendingWindow?.start || (plan?.chosen ? new Date(plan.chosen) : tomorrow);
  const end = ui.pendingWindow?.end || (plan?.chosen ? new Date(plan.chosenEnd || new Date(plan.chosen).getTime() + 2 * 3600000) : new Date(tomorrow.getTime() + 2 * 3600000));
  $("planDate").value = dateInputValue(start);
  $("planFrom").value = timeInputValue(start);
  $("planTo").value = timeInputValue(end);
  setPlanMode(ui.pendingWindow || plan?.chosen || !plan ? "set" : "tentative");
  // One menu for both: the same time every week/month (repeat), or "again" with a new date each time (cadence).
  const current = plan?.cadence ? `again:${plan.cadence}` : plan?.repeat || "none";
  $("planRepeat").innerHTML = [
    ...REPEATS.map((entry) => ({ value: entry.key, label: entry.label })),
    ...CADENCES.filter((entry) => entry.key !== "none").map((entry) => ({ value: `again:${entry.key}`, label: entry.label })),
  ].map((entry) => `<option value="${entry.value}"${current === entry.value ? " selected" : ""}>${entry.label}</option>`).join("");
  openDialog(dialogs.plan);
  return true;
}

$("tentativePlanButton").addEventListener("click", () => {
  ui.pendingWindow = null;
  openPlanDialog(null);
});

// What the React plan list (src/islands/PlanTabs.tsx) can ask for.
provide("newPlan", () => {
  ui.pendingWindow = null;
  openPlanDialog(null);
});
provide("selectPlan", (id) => {
  ui.planId = id;
  ui.voteOpen = false;
  renderPlan();
});
$("tentativePlanDialog").addEventListener("close", () => {
  ui.pendingWindow = null;
});

for (const input of document.querySelectorAll('input[name="timing"]')) {
  input.addEventListener("change", () => {
    const isRange = input.value === "range";
    $("dateRangeFields").hidden = !isRange;
    $("planStart").required = isRange;
    $("planEnd").required = isRange;
  });
}

$("tentativePlanForm").addEventListener("submit", singleFlight(async (event) => {
  event.preventDefault();
  const form = new FormData(event.target);
  const plan = {
    // A stable id lets calendars recognise this plan again when it moves.
    id: (ui.editingPlanId && planIn(session.state, ui.editingPlanId)?.id) || createId("plan"),
    activity: String(form.get("activity") || "").trim(),
    location: String(form.get("location") || "").trim(),
    audience: String(form.get("audience") || session.state.name),
    timing: String(form.get("timing") || "week"),
    start: String(form.get("start") || ""),
    end: String(form.get("end") || ""),
    ...(String(form.get("repeat") || "").startsWith("again:")
      ? { repeat: "none", cadence: String(form.get("repeat")).slice(6) }
      : { repeat: String(form.get("repeat") || "none") }),
    ...(normalizeDecideBy(String(form.get("decideBy") || "")) ? { decideBy: String(form.get("decideBy")) } : {}),
    ...(normalizeQuorum(String(form.get("quorum") || "")) ? { quorum: normalizeQuorum(String(form.get("quorum") || "")) } : {}),
    updatedAt: new Date().toISOString(),
  };
  const previous = planIn(session.state, plan.id);
  const settingTime = form.get("mode") === "set";
  let picked = null;
  if (settingTime) {
    const date = String(form.get("date") || "");
    const from = new Date(`${date}T${form.get("from")}`);
    const to = new Date(`${date}T${form.get("to")}`);
    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
      showToast("Pick a day and a time.");
      return;
    }
    if (to <= from) {
      showToast("The plan ends before it starts.");
      return;
    }
    picked = { chosen: from.toISOString(), chosenEnd: to.toISOString(), timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone, chosenBy: memberId };
    Object.assign(plan, { timing: "range", start: date, end: date });
  }
  ui.pendingWindow = null;
  if (plan.timing === "range" && plan.start && plan.end && plan.end < plan.start) {
    showToast("The end of the range comes before the start.");
    return;
  }
  // The plan being saved is the one on screen (if it doesn't land, the list falls back to the next plan).
  ui.planId = plan.id;
  const saved = await mutate((draft) => {
    // Editing keeps the picked time, votes, RSVPs and comments, read from the
    // copy being saved: if someone else saved first, theirs are kept too.
    const kept = {};
    const existing = planIn(draft, plan.id);
    if (existing) {
      for (const key of ["chosen", "chosenEnd", "timeZone", "timeVotes", "rsvp", "createdBy", "createdAt", "chosenBy", "nudgedAt", "comments", "round", "lastDoneAt", "places", "chosenPlace"]) {
        if (existing[key] !== undefined) kept[key] = existing[key];
      }
      // Typing a different place in the form replaces the picked place option.
      const pickedPlace = (existing.places || []).find((place) => place.id === existing.chosenPlace);
      if (pickedPlace && pickedPlace.name !== plan.location) delete kept.chosenPlace;
    } else {
      kept.createdBy = memberId;
      kept.createdAt = new Date().toISOString();
    }
    // Keeping the time picked only when the plan still has a set time; "Tentative" reopens the vote.
    if (!settingTime) for (const key of ["chosen", "chosenEnd", "chosenBy"]) delete kept[key];
    const next = { ...plan, ...kept, ...(picked || {}) };
    draft.plans = existing ? draft.plans.map((entry) => (entry.id === plan.id ? next : entry)) : [...(draft.plans || []), next];
  }, { note: picked ? `Plan: ${plan.activity}, ${formatDayStamp(new Date(picked.chosen))} at ${formatClock(new Date(picked.chosen))}` : `Tentative plan: ${plan.activity}` });
  if (!picked) ui.voteOpen = true;
  renderPlan();
  dialogs.plan.close();
  showToast(picked
    ? `Plan made: ${formatDayStamp(new Date(picked.chosen))} at ${formatClock(new Date(picked.chosen))}.`
    : "Plan saved. Vote on a time.", { near: "#tentativePlanSection .tentative-card" });
  // Tell the group once (people with notifications on get a push).
  if (saved && picked && picked.chosen !== previous?.chosen) announce("time-chosen", plan.id);
  else if (saved && !previous) announce("plan-proposed", plan.id);
}, () => "submit"));

// A suggested time is a time option with your vote on it, so everyone (guests too) can vote for it.
// Returns true once it's added, so the card can close its form.
provide("suggestTime", singleFlight(async (day, from) => {
  const start = new Date(`${day}T${from}`);
  if (Number.isNaN(start.getTime())) return showToast("Pick a day and a time."), false;
  if (start <= new Date()) return showToast("Pick a time that hasn't happened yet."), false;
  const key = start.toISOString();
  const planId = currentPlan()?.id;
  await mutate((draft) => {
    const plan = planIn(draft, planId);
    if (!plan || (plan.timeVotes?.[key] || []).includes(memberId)) return;
    plan.timeVotes = toggleTimeVote(plan.timeVotes, key, memberId);
  });
  ui.voteOpen = true;
  renderPlan();
  showToast(`Suggested ${formatDayStamp(start)} at ${formatClock(start)}, with your vote. Others can vote on it now.`);
  return true;
}));

provide("rsvp", singleFlight(async (answer, note) => {
  let result = null;
  const planId = currentPlan()?.id;
  await mutate((draft) => {
    const plan = planIn(draft, planId);
    const occurrence = plan && nextOccurrence(plan);
    if (!occurrence) return;
    plan.rsvp = applyRsvp(plan, occurrence, memberId, answer, note);
    result = plan.rsvp.answers[memberId] || null;
  });
  if (note !== undefined) return showToast(result ? "Reason saved." : "Reason saved, once you answer maybe or can’t make it.");
  showToast(result === "yes" ? "You’re going." : result === "maybe" ? "Marked as maybe." : result === "no" ? "Got it — you can’t make it." : "Answer cleared.");
}));

provide("removePlan", async () => {
  const removing = currentPlan();
  if (!removing) return;
  await mutate((draft) => {
    draft.plans = (draft.plans || []).filter((plan) => plan.id !== removing.id);
  }, { note: `Plan removed: ${removing.activity}` });
  ui.planId = null;
  showToast("Plan removed.");
});

provide("addPlace", singleFlight(async (name, url = "") => {
  const clean = String(name || "").replace(/\s+/g, " ").trim();
  if (!clean) return showToast("Type a place first."), false;
  const planId = currentPlan()?.id;
  await mutate((draft) => {
    const plan = planIn(draft, planId);
    if (plan) plan.places = addPlace(plan.places || [], { name: clean, url, id: placeId() }, memberId);
  });
  showToast(`Added ${clean}, with your vote.`);
  return true;
}));
// People who have left the group but still have a share on a bill (lib/split.js).
function formerIds() {
  return [...(session.state.formerMemberIds || []), ...(session.state.removedMemberIds || [])];
}
// Bill: the payer or anyone in the group can save the amounts; each person marks only their own share paid.
provide("saveBill", singleFlight(async (fields) => {
  if (session.guest) return false;
  const planId = currentPlan()?.id;
  // Current members and people who have left (their shares stay on the bill).
  const ids = new Set([...session.state.members.filter((member) => !member.pending).map((member) => member.id), ...formerIds()]);
  const base = equalBill({ totalCents: fields.totalCents, paidBy: fields.paidBy, members: fields.splitWith, name: "Bill" });
  const bill = base && normalizeBill({ ...base, tipCents: fields.tipCents || 0, taxCents: fields.taxCents || 0, paidUp: fields.paidUp || [] }, ids);
  if (!bill) return showToast("Pick who paid, and who is splitting it."), false;
  await mutate((draft) => {
    const plan = planIn(draft, planId);
    if (plan) plan.bill = bill;
  }, { note: "Bill saved" });
  showToast("Bill saved.");
  return true;
}));
provide("clearBill", async () => {
  if (session.guest) return;
  const planId = currentPlan()?.id;
  await mutate((draft) => {
    const plan = planIn(draft, planId);
    if (plan) delete plan.bill;
  }, { note: "Bill cleared" });
  showToast("Bill cleared.");
});
provide("markMyShare", async (paid) => {
  if (session.guest || !memberId) return;
  const planId = currentPlan()?.id;
  await mutate((draft) => {
    const plan = planIn(draft, planId);
    if (!plan?.bill) return;
    const others = plan.bill.paidUp.filter((id) => id !== memberId);
    plan.bill.paidUp = paid ? [...others, memberId] : others;
  });
  showToast(paid ? "Marked as paid." : "Marked as not paid yet.");
});

// Tablemate food (lib/food.js). Needs the signed-in person's own token; the Tablemate link must be on for their own places.
async function tablemateToken() {
  const { data } = (await supabaseClient?.auth.getSession()) || {};
  return data?.session?.access_token || "";
}
provide("loadTablemate", singleFlight(async (blendId) => {
  const token = await tablemateToken();
  if (!token || !AUTH_CONFIG.configured) return { error: "Sign in to use Tablemate." };
  const out = { linked: null, group: null, error: "" };
  try {
    const own = linkedPlacesCall({ supabaseUrl: AUTH_CONFIG.supabaseUrl, anonKey: AUTH_CONFIG.supabaseAnonKey, accessToken: token });
    const res = await fetch(own.url, own.init);
    out.linked = res.ok ? foodPicksFromRows(await res.json()) : [];
    if (blendId) {
      const group = groupShortlistCall({ functionsUrl: `${AUTH_CONFIG.supabaseUrl}/functions/v1`, anonKey: AUTH_CONFIG.supabaseAnonKey, accessToken: token, blendId });
      const shown = await fetch(group.url, group.init);
      out.group = shown.ok ? foodPicksFromShortlist(await shown.json()) : [];
    }
  } catch {
    out.error = "Couldn't reach Tablemate just now. Try again.";
  }
  return out;
}));
provide("addTablematePicks", singleFlight(async (picks) => {
  const planId = currentPlan()?.id;
  await mutate((draft) => {
    const plan = planIn(draft, planId);
    if (plan) plan.places = addFoodPicks(plan.places || [], picks, memberId);
  });
  showToast(`Added ${picks.length} from Tablemate.`);
}));
provide("setFoodBlend", singleFlight(async (blendId) => {
  const planId = currentPlan()?.id;
  const id = foodBlendId(blendId);
  if (String(blendId || "").trim() && !id) return showToast("That isn't a Tablemate group id."), false;
  await mutate((draft) => {
    const plan = planIn(draft, planId);
    if (plan) Object.assign(plan, setFoodBlend(plan, id));
  });
  return true;
}));
// A group pick: the plan takes the place, and Tablemate is told too (only the blend's owner gets through).
provide("pickTablemateGroupPlace", singleFlight(async (pick) => {
  const token = await tablemateToken();
  const planId = currentPlan()?.id;
  const blendId = foodBlendId(currentPlan()?.foodBlendId);
  await mutate((draft) => {
    const plan = planIn(draft, planId);
    if (!plan) return;
    plan.places = addFoodPicks(plan.places || [], [pick], memberId);
    const place = plan.places.find((entry) => entry.externalId === pick.externalId) || plan.places.find((entry) => entry.name === pick.name);
    if (place) {
      plan.chosenPlace = place.id;
      plan.location = place.name;
    }
  });
  if (token && blendId && pick.externalId) {
    const call = groupPickCall({ functionsUrl: `${AUTH_CONFIG.supabaseUrl}/functions/v1`, anonKey: AUTH_CONFIG.supabaseAnonKey, accessToken: token, blendId, tablematePlaceId: pick.externalId });
    fetch(call.url, call.init).catch(() => {});
  }
  showToast(`Picked ${pick.name}.`);
}));

provide("votePlace", singleFlight(async (id) => {
  const planId = currentPlan()?.id;
  await mutate((draft) => {
    const plan = planIn(draft, planId);
    if (plan) plan.places = togglePlaceVote(plan.places || [], id, memberId);
  });
}));
provide("removePlace", async (id) => {
  const planId = currentPlan()?.id;
  await mutate((draft) => {
    const plan = planIn(draft, planId);
    if (!plan) return;
    plan.places = removePlace(plan.places || [], id, memberId);
    if (plan.chosenPlace === id && !plan.places.some((place) => place.id === id)) Object.assign(plan, pickPlace(plan, null));
  });
});
provide("pickPlace", singleFlight(async (id) => {
  if (session.guest) return;
  const planId = currentPlan()?.id;
  let name = "";
  await mutate((draft) => {
    const plan = planIn(draft, planId);
    if (!plan) return;
    const next = pickPlace(plan, id);
    Object.keys(plan).forEach((key) => delete plan[key]);
    Object.assign(plan, next);
    name = next.location;
  });
  showToast(id ? `Picked ${name}.` : "Place cleared.");
}));

// Tablemate pick (lib/winner-accept.js): only the plan's owner sees the button; nothing is added until Accept.
let pendingWinner = null;
function syncTablematePickRow(plan) {
  const row = document.getElementById("tablematePickRow");
  if (row) row.hidden = !plan || session.guest || plan.createdBy !== memberId;
}
$("tablematePickButton").addEventListener("click", () => {
  pendingWinner = null;
  $("tablematePickText").value = "";
  $("tablematePickPreview").textContent = "";
  $("tablematePickAccept").disabled = true;
  openDialog($("tablematePickDialog"));
});
$("tablematePickRead").addEventListener("click", () => {
  const result = readWinnerHandoffText($("tablematePickText").value);
  pendingWinner = result.ok ? result.handoff : null;
  $("tablematePickPreview").textContent = result.ok ? winnerCardText(result.handoff) : `That pick can't be used: ${result.error}.`;
  $("tablematePickAccept").disabled = !result.ok;
});
$("tablematePickAccept").addEventListener("click", async () => {
  if (!pendingWinner) return;
  const handoff = pendingWinner;
  const planId = currentPlan()?.id;
  let error = "";
  await mutate((draft) => {
    const plan = planIn(draft, planId);
    if (!plan) return;
    const result = acceptWinner(plan, handoff, { memberId, isOwner: plan.createdBy === memberId });
    error = result.error;
    if (error) return;
    Object.keys(plan).forEach((key) => delete plan[key]);
    Object.assign(plan, result.plan);
  });
  pendingWinner = null;
  $("tablematePickDialog").close();
  showToast(error || `Picked ${handoff.placeName} from Tablemate.`);
});
// Closing Credits movie night (lib/watch-night.js): shown first; the plan is added only on Add.
let pendingNight = null;
$("watchNightButton").addEventListener("click", () => {
  pendingNight = null;
  $("watchNightFile").value = "";
  $("watchNightPreviewText").textContent = "";
  $("watchNightAdd").disabled = true;
  openDialog($("watchNightDialog"));
});
$("watchNightFile").addEventListener("change", async (event) => {
  const file = event.target.files?.[0];
  if (!file) return;
  const result = file.size > 16 * 1024 ? { ok: false, error: "the file is too large" } : readWatchNightText(await file.text());
  pendingNight = result.ok ? result.night : null;
  $("watchNightPreviewText").textContent = result.ok ? watchNightPreview(result.night).join(" · ") : `That file can't be used: ${result.error}.`;
  $("watchNightAdd").disabled = !result.ok;
});
$("watchNightAdd").addEventListener("click", async () => {
  if (!pendingNight || session.guest) return;
  const id = createId("plan");
  const plan = planFromWatchNight(pendingNight, { id, memberId, audience: session.state.name, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone, now: new Date() });
  pendingNight = null;
  if (!plan) return showToast("That night has no valid date.");
  if ((session.state.plans || []).length >= LIMITS.plans) return showToast(`You already have ${LIMITS.plans} plans. Remove one first.`);
  ui.planId = id;
  const saved = await mutate((draft) => {
    draft.plans = [...(draft.plans || []), plan];
  });
  $("watchNightDialog").close();
  showToast(planIn(session.state, id) ? "Movie night added. Vote on a film." : "Could not save that night.");
});
// Constellations file (lib/constellations-import.js): preview only. Matching busy times to groups is not built yet.
$("constellationsButton").addEventListener("click", () => {
  $("constellationsFile").value = "";
  $("constellationsPreviewText").textContent = "";
  openDialog($("constellationsDialog"));
});
$("constellationsFile").addEventListener("change", async (event) => {
  const file = event.target.files?.[0];
  if (!file) return;
  const result = readConstellationsText(await file.text());
  if (!result.ok) {
    $("constellationsPreviewText").textContent = `That file can't be used: ${result.error}.`;
    return;
  }
  const summary = previewConstellationsImport(result);
  const people = `${summary.people} ${summary.people === 1 ? "person" : "people"}`;
  const blocks = `${summary.blocks} busy ${summary.blocks === 1 ? "block" : "blocks"}`;
  $("constellationsPreviewText").textContent = `${people}, ${blocks}, times in ${summary.timeZone}. Nothing has been added.`;
});

provide("voteTime", singleFlight(async (key) => {
  const planId = currentPlan()?.id;
  const adding = !(planIn(session.state, planId)?.timeVotes?.[key] || []).includes(memberId);
  await mutate((draft) => {
    const plan = planIn(draft, planId);
    if (!plan) return;
    plan.timeVotes = toggleTimeVote(plan.timeVotes, key, memberId);
  });
  showToast(adding ? "Vote added." : "Vote removed.");
}));

/**
 * Pencils the plan in at `chosen`. A suggestion is the whole free stretch,
 * which can be most of a day: the event itself runs for the group's own
 * "shortest window" setting, and never past the end of the free stretch.
 */
async function pickPlanTime(chosen, windowEnd) {
  if (session.guest) return;
  const planLength = settings().minWindowHours * 3600 * 1000;
  const chosenEnd = new Date(Math.min(chosen.getTime() + planLength, windowEnd || Infinity));
  const planId = currentPlan()?.id;
  const picked = await mutate((draft) => {
    const plan = planIn(draft, planId);
    if (!plan) return;
    // The same rule the server applies: a moved time clears earlier yeses and keeps how many there were.
    const before = structuredClone(plan);
    plan.chosen = chosen.toISOString();
    plan.chosenEnd = chosenEnd.toISOString();
    plan.chosenBy = memberId;
    plan.timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    plan.updatedAt = new Date().toISOString();
    plan.rsvp = mergeMemberRsvp(before, plan, memberId) || plan.rsvp;
  }, { note: `Pencilled in for ${formatDayStamp(chosen)} at ${formatClock(chosen)}` });
  showToast(`Pencilled in for ${formatDayStamp(chosen)} at ${formatClock(chosen)}.`);
  if (picked) announce("time-chosen", planId);
}

/* People */

/** Owner-only: make a signed-in member an organizer (plans and polls), or take it back. */
function memberRoleButton(member) {
  if (!canRemoveMembers() || member.guest || member.id === memberId || member.userId === session.state.ownerId) return "";
  const organizer = member.role === "organizer";
  return `<button type="button" class="member-only" data-member-role="${escapeAttribute(member.id)}">${organizer ? "Stop organizing" : "Make organizer"}</button>`;
}

async function setMemberRole(id) {
  const member = session.state.members.find((entry) => entry.id === id);
  if (!member) return;
  const organizer = member.role !== "organizer";
  const saved = await mutate(
    (draft) => {
      const target = draft.members.find((entry) => entry.id === id);
      if (!target) return;
      if (organizer) target.role = "organizer";
      else delete target.role;
    },
    { note: `${member.name} is ${organizer ? "an organizer" : "a member"} now` }
  );
  renderSavedPeople();
  showToast(saved === false ? "Couldn't change their role." : organizer ? `${member.name} can now manage plans and polls.` : `${member.name} is a member again.`);
}

$("savedPeople").addEventListener("click", (event) => {
  const button = event.target.closest("[data-member-role]");
  if (button) setMemberRole(button.dataset.memberRole);
});

function renderSavedPeople() {
  $("inviteLink").value = inviteUrl();
  $("pickInviteContact").hidden = typeof navigator.contacts?.select !== "function";
  $("textInvite").setAttribute("aria-disabled", String(Boolean(session.state.invite?.revoked || session.state.settings.locked)));
  $("groupName").value = session.state.name;
  $("savedPeople").innerHTML = session.state.members
    .map(
      (member) => `<div class="saved-person${member.guest ? " is-guest" : ""}"><span class="saved-person-icon">•</span><span>${escapeHtml(member.name)}</span><small>${member.id === memberId ? (member.guest ? "You (guest)" : "You") : member.guest ? "Guest" : member.pending ? "Invited" : "Sharing"}</small>${
        member.id === memberId || !canRemoveMembers() ? "" : `<button type="button" class="member-only" data-remove-member="${escapeAttribute(member.id)}" aria-label="Remove ${escapeAttribute(member.name)}">${svgIcon("x")}</button>`
      }${memberRoleButton(member)}</div>`
    )
    .join("");
  renderInviteControls();
  renderClaimPrompt();
  renderFriends();
}

$("pickInviteContact").addEventListener("click", async () => {
  try {
    const [contact] = await navigator.contacts.select(["tel"], { multiple: false });
    const phone = contact?.tel?.find((value) => normalizePhone(value));
    if (phone) $("invitePhone").value = phone;
    else if (contact) showToast("That contact has no usable phone number.");
  } catch (error) {
    if (error?.name !== "AbortError") showToast("Could not open contacts. Enter a number instead.");
  }
});

$("textInvite").addEventListener("click", (event) => {
  if (session.state.invite?.revoked || session.state.settings.locked) {
    event.preventDefault();
    showToast("This group's invite link is off or limited to signed-in members.");
    return;
  }
  const phone = normalizePhone($("invitePhone").value);
  if (!phone) {
    event.preventDefault();
    $("invitePhone").focus();
    showToast("Enter a phone number to text the invite.");
    return;
  }
  const message = `Join ${session.state.name} on Waddle: ${inviteUrl()}`;
  event.currentTarget.href = `sms:${phone}?body=${encodeURIComponent(message)}`;
});

/** Turn the invite link off, or make a new one (owners; the server checks). */
function renderInviteControls() {
  const invite = session.state.invite;
  const box = $("inviteControls");
  box.hidden = !invite || Boolean(session.guest) || !ui.user;
  if (box.hidden) return;
  const guests = session.state.members.filter((member) => member.guest).length;
  if (session.state.settings.locked) {
    $("inviteStatus").textContent = "Only signed-in members can join this group, so the link doesn't let guests in. Turn off \u201cOnly signed-in members can edit\u201d in Settings to allow guests.";
    $("revokeInvite").hidden = true;
    $("renewInvite").hidden = true;
    return;
  }
  $("renewInvite").hidden = false;
  $("inviteStatus").textContent = invite.revoked
    ? "The link is off: nobody new can join with it, and guests can't open the group."
    : `Anyone with this link can join as a guest with just a name${guests ? ` (${guests} so far)` : ""}. Guests see names, busy/free times, plans, votes and comments, never calendar event names or places.`;
  $("revokeInvite").hidden = invite.revoked;
  $("renewInvite").textContent = invite.revoked ? "Make a new link" : "New link";
}

$("revokeInvite").addEventListener("click", async () => {
  const { ok, payload } = await workspaceAction({ action: "invite-revoke" });
  renderSavedPeople();
  showToast(ok ? "Invite link turned off. Guests can't open the group any more." : payload.error || "Couldn't turn the link off.");
});

$("renewInvite").addEventListener("click", async () => {
  const { ok, payload } = await workspaceAction({ action: "invite-renew" });
  renderSavedPeople();
  if (ok) await shareInvite("New invite link made; the old one stopped working.");
  else showToast(payload.error || "Couldn't make a new link.");
});

/**
 * Somebody who opened an invite link without an account can say which pending
 * person they are, instead of adding themselves a second time.
 */
function renderClaimPrompt() {
  const container = $("savedPeople");
  const claimable = session.state.members.filter((member) => member.pending && member.id !== memberId);
  const existing = container.parentElement.querySelector(".claim-row");
  if (existing) existing.remove();
  if (!claimable.length) return;

  const row = document.createElement("div");
  row.className = "claim-row";
  row.innerHTML = `<span>Are you one of these people?</span>
    <select class="text-input" id="claimTarget">${claimable
      .map((member) => `<option value="${escapeAttribute(member.id)}">${escapeHtml(member.name)}</option>`)
      .join("")}</select>
    <button class="outline-button" type="button" id="claimInviteButton">That's me</button>`;
  container.after(row);
  $("claimInviteButton").addEventListener("click", () => claimInvite($("claimTarget").value));
}

/* ------------------------------------------------------------- friends */

async function loadFriends({ force = false } = {}) {
  if (!friendStore || !ui.user) {
    friends.rows = [];
    friends.profiles = {};
    friends.loaded = false;
    renderFriends();
    return;
  }
  if (friends.loaded && !force) return;
  const { data, error } = await friendStore.list();
  if (error) {
    friends.loaded = false;
    renderFriends(error.message);
    return;
  }
  friends.rows = data;
  const { data: profiles } = await friendStore.profiles(profileIdsFor(data));
  friends.profiles = profiles || {};
  friends.loaded = true;
  renderFriends();
  renderMyCalendar();
  schedulePublish();
}

function friendGroups() {
  return partitionRequests(friends.rows, { userId: ui.user?.id, email: ui.user?.email, phone: ui.user?.phone });
}

function friendRowMarkup(row, actions, { withStatus = false } = {}) {
  const party = describeParty(row, { userId: ui.user?.id, profiles: friends.profiles });
  const photo = safeImageUrl(party.photo);
  const status = withStatus ? statusLine(party.id) : null;
  return `<div class="friend-row">
    <div class="avatar avatar-lilac${status?.kind === "free-now" ? " is-free" : ""}"${photo ? ` style="background-image:url(&quot;${escapeAttribute(photo)}&quot;);background-size:cover;background-position:center"` : ""}>${photo ? "" : escapeHtml(/\p{L}/u.test(party.name || "") ? initialsFor(party.name) : "#")}</div>
    <div><strong>${escapeHtml(party.name)}</strong><small>${escapeHtml(party.pendingSignup ? "Waiting for them to sign in" : party.email || party.phone || "")}</small>${
      status ? `<small class="friend-status ${status.kind}">${escapeHtml(status.text)}</small>` : ""
    }</div>
    <div class="friend-actions">${actions}</div>
  </div>`;
}

function renderFriends(errorMessage) {
  renderUpkeepToday();
  const signedIn = Boolean(friendStore && ui.user);
  $("friendsSignedOut").hidden = signedIn;
  $("friendsSignedIn").hidden = !signedIn;
  if (!signedIn) {
    $("friendBadge").hidden = true;
    $("friendsNavBadge").hidden = true;
    return;
  }

  const { incoming, outgoing, friends: accepted } = friendGroups();
  if (addFriendDefault && friends.loaded) {
    $("addFriend").open = accepted.length === 0;
    addFriendDefault = false;
  }

  $("incomingSection").hidden = !incoming.length;
  $("incomingList").innerHTML = incoming
    .map((row) =>
      friendRowMarkup(
        row,
        `<button type="button" class="accept" data-accept="${escapeAttribute(row.id)}">Accept</button><button type="button" class="quiet danger" data-decline="${escapeAttribute(row.id)}">Decline</button>`
      )
    )
    .join("");

  $("outgoingSection").hidden = !outgoing.length;
  $("outgoingList").innerHTML = outgoing
    .map((row) => friendRowMarkup(row, `<button type="button" class="quiet danger" data-withdraw="${escapeAttribute(row.id)}">Withdraw</button>`))
    .join("");

  $("friendList").innerHTML = accepted.length
    ? accepted
        .map((row) => {
          const party = describeParty(row, { userId: ui.user?.id, profiles: friends.profiles });
          const match = findMemberForParty(session.state.members, party);
          // A row matched only by name is probably them, but nothing proves it
          // yet — offer to link it rather than silently adding a second copy.
          const linked = match && party.id && match.userId === party.id;
          // In a 1-on-1 there is nobody else to add: that's what a group is for.
          const action = groupKind() === "pair"
            ? ""
            : linked
              ? `<button type="button" class="quiet" disabled>In this group</button>`
              : match
                ? `<button type="button" class="quiet" data-add-friend="${escapeAttribute(row.id)}">Link to them</button>`
                : `<button type="button" class="quiet" data-add-friend="${escapeAttribute(row.id)}">Add to this group</button>`;
          const calendar = party.id
            ? `<button type="button" data-view-profile="${escapeAttribute(party.id)}">Profile</button>` +
              `<button type="button" data-view-calendar="${escapeAttribute(party.id)}" data-friend-name="${escapeAttribute(party.name)}">Calendar</button>` +
              `<button type="button" class="accept" data-one-on-one="${escapeAttribute(party.id)}">1-on-1</button>`
            : "";
          return friendRowMarkup(row, calendar + action, { withStatus: true });
        })
        .join("")
    : `<p class="form-hint">${escapeHtml(errorMessage || "No friends yet. Send a request above, or just share the invite link.")}</p>`;

  renderStatusCard();
  $("friendBadge").textContent = String(incoming.length);
  $("friendBadge").hidden = incoming.length === 0;
  $("friendsNavBadge").textContent = String(incoming.length);
  $("friendsNavBadge").hidden = incoming.length === 0;
  $("friendsTab").textContent = incoming.length ? `Friends (${incoming.length})` : "Friends";
}

$("friendsSignInButton").addEventListener("click", () => {
  dialogs.friends.close();
  openDialog(dialogs.account);
});

/** The Friends page: requests, your friends, and 1-on-1s. No group needed. */
let addFriendDefault = true;

function openFriends() {
  if (dialogs.people.open) dialogs.people.close();
  // Open the add-a-friend section only while the person has no friends yet; their choice is kept after that.
  addFriendDefault = true;
  renderFriends();
  openDialog(dialogs.friends);
  loadFriends();
}

$("friendsButton").addEventListener("click", openFriends);

let profileFriend = null;

async function openFriendProfile(friendId) {
  const match = acceptedFriends().find(({ party }) => party.id === friendId);
  if (!match || !ui.user) return;
  profileFriend = match.party;
  $("friendProfileName").textContent = match.party.name;
  $("friendProfileAvatar").textContent = initialsFor(match.party.name);
  fillUpkeepForm(friendId);
  $("friendHangoutCount").textContent = "Loading your plans…";
  $("friendHangoutList").replaceChildren();
  openDialog(dialogs.friendProfile);
  await loadRemoteGroups();
  if (profileFriend?.id !== friendId || !dialogs.friendProfile.open) return;
  const remote = groupsState.hangouts.filter((entry) => entry.with?.includes(friendId) && Date.parse(entry.end) <= Date.now());
  const local = completedTogether(session.state.hangouts, ui.user.id, friendId).map((entry) => ({ ...entry, group: session.state.name, slug: session.slug }));
  const byEvent = new Map();
  for (const entry of [...remote, ...local]) byEvent.set(`${entry.slug}:${entry.planId}:${entry.at}`, entry);
  const hangouts = [...byEvent.values()].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  $("friendHangoutCount").textContent = `${hangouts.length} ${hangouts.length === 1 ? "time" : "times"} together`;
  $("friendHangoutList").innerHTML = hangouts.length
    ? hangouts.map((entry) => `<div class="friend-hangout-row"><strong>${escapeHtml(new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(entry.at)))}</strong><small>${escapeHtml(entry.group)}</small></div>`).join("")
    : '<p class="form-hint">No completed plans together yet. A date appears here after you both RSVP Yes and the plan ends.</p>';
}

/* Friendship upkeep (lib/upkeep.js): private notes, birthdays, catch-up
   reminders and follow-ups. Only you see them: kept on this device and in
   your own row (friend_upkeep), never in a group, a share or a notification
   about anyone. Nothing here contacts anyone. */

function saveUpkeep(next) {
  upkeep = normalizeUpkeep(next);
  writeJson(UPKEEP_STORAGE, upkeep);
  clearTimeout(upkeepUploadTimer);
  upkeepUploadTimer = setTimeout(uploadUpkeep, 800);
  renderUpkeepToday();
}

async function uploadUpkeep() {
  if (!upkeepStore || !ui.user) return;
  // Merges the account's copy first, so an old copy here cannot overwrite a newer note saved on another device.
  const { error, upkeep: merged, changed } = await pushUpkeep(upkeepStore, ui.user.id, upkeep);
  // Until the table exists the notes simply stay on this device.
  if (error) return console.warn("Friend notes not synced:", error.message);
  if (changed) {
    upkeep = merged;
    writeJson(UPKEEP_STORAGE, upkeep);
    renderUpkeepToday();
  }
}

async function loadRemoteUpkeep() {
  if (!upkeepStore || !ui.user) return;
  const { data, error } = await upkeepStore.load(ui.user.id);
  if (error) return;
  const merged = mergeUpkeep(upkeep, data?.upkeep || null);
  const changed = JSON.stringify(merged) !== JSON.stringify(upkeep);
  upkeep = merged;
  writeJson(UPKEEP_STORAGE, upkeep);
  if (changed || !data) uploadUpkeep();
  renderUpkeepToday();
}

/** The last time together per friend, from every group you're in (plus this one). */
function lastSeenByFriend() {
  const entries = [...groupsState.hangouts];
  if (ui.user) {
    for (const { party } of acceptedFriends()) {
      for (const entry of completedTogether(session.state.hangouts, ui.user.id, party.id)) entries.push({ ...entry, with: [party.id] });
    }
  }
  return lastTogetherByFriend(entries);
}

function renderUpkeepToday() {
  const section = $("upkeepToday");
  const friendsNow = acceptedFriends().map(({ party }) => ({ id: party.id, name: party.name }));
  const items = ui.user && !session.guest ? upkeepSuggestions(upkeep, friendsNow, lastSeenByFriend()) : [];
  section.hidden = !items.length;
  $("upkeepList").innerHTML = items
    .map((item) => {
      const action =
        item.kind === "follow-up"
          ? `<button type="button" class="text-button" data-upkeep-done="${escapeHtml(item.followUpId)}">Done</button>`
          : item.kind === "reconnect"
            ? `<button type="button" class="text-button" data-upkeep-plan="${escapeHtml(item.friendId)}">Plan 1-on-1</button><button type="button" class="text-button subtle" data-upkeep-snooze="${escapeHtml(item.friendId)}">Snooze 2 weeks</button>`
            : `<button type="button" class="text-button" data-upkeep-open="${escapeHtml(item.friendId)}">Open</button>`;
      return `<li class="upkeep-item" data-kind="${item.kind}"><div><strong>${escapeHtml(item.title)}</strong><small>${escapeHtml(item.why)}</small></div><div class="upkeep-actions">${action}</div></li>`;
    })
    .join("");
}

$("upkeepList").addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (!button) return;
  if (button.dataset.upkeepDone) {
    saveUpkeep(setFollowUpDone(upkeep, button.dataset.upkeepDone, true));
    showToast("Marked as done.");
  } else if (button.dataset.upkeepSnooze) {
    const until = new Date();
    until.setDate(until.getDate() + 14);
    saveUpkeep(updatePerson(upkeep, button.dataset.upkeepSnooze, { snoozedUntil: localDay(until) }));
    showToast("Snoozed for 2 weeks.");
  } else if (button.dataset.upkeepPlan) startOneOnOne(button.dataset.upkeepPlan);
  else if (button.dataset.upkeepOpen) openFriendProfile(button.dataset.upkeepOpen);
});

$("upkeepBirthMonth").innerHTML = ['<option value="">Month</option>', ...Array.from({ length: 12 }, (_, index) => `<option value="${index + 1}">${new Intl.DateTimeFormat(undefined, { month: "long" }).format(new Date(2000, index, 1))}</option>`)].join("");
$("upkeepCadence").innerHTML = UPKEEP_CADENCES.map((entry) => `<option value="${entry.key}">${escapeHtml(entry.label)}</option>`).join("");

function fillUpkeepForm(friendId) {
  const person = upkeep.people[friendId] || {};
  $("upkeepNote").value = person.note || "";
  $("upkeepInterests").value = (person.interests || []).join(", ");
  $("upkeepBirthMonth").value = person.birthday ? String(person.birthday.month) : "";
  $("upkeepBirthDay").value = person.birthday ? String(person.birthday.day) : "";
  $("upkeepBirthYear").value = person.birthday?.year ? String(person.birthday.year) : "";
  $("upkeepCadence").value = person.cadence || "none";
  renderFollowUps(friendId);
}

function renderFollowUps(friendId) {
  const items = upkeep.followUps.filter((item) => item.friendId === friendId);
  $("followUpList").innerHTML = items.length
    ? items
        .map((item) => `<li class="${item.done ? "done" : ""}"><label><input type="checkbox" data-follow-up="${escapeHtml(item.id)}"${item.done ? " checked" : ""} /> ${escapeHtml(item.text)}${item.due ? ` <small>${escapeHtml(formatDayStamp(new Date(`${item.due}T12:00:00`)))}</small>` : ""}</label><button type="button" class="text-button subtle" data-remove-follow-up="${escapeHtml(item.id)}" aria-label="Remove">Remove</button></li>`)
        .join("")
    : '<li class="form-hint">Nothing to follow up on.</li>';
}

$("upkeepForm").addEventListener("submit", (event) => {
  event.preventDefault();
  if (!profileFriend) return;
  const month = Number($("upkeepBirthMonth").value);
  const day = Number($("upkeepBirthDay").value);
  const year = Number($("upkeepBirthYear").value);
  saveUpkeep(updatePerson(upkeep, profileFriend.id, {
    note: $("upkeepNote").value,
    interests: $("upkeepInterests").value.split(","),
    birthday: month && day ? { month, day, ...(year ? { year } : {}) } : null,
    cadence: $("upkeepCadence").value,
  }));
  if (month && day && !upkeep.people[profileFriend.id]?.birthday) showToast("That birthday isn't a real date, so it wasn't saved.");
  else showToast("Saved. Only you can see this.");
});

$("followUpAdd").addEventListener("click", () => {
  if (!profileFriend) return;
  const body = $("followUpText").value.trim();
  if (!body) return showToast("Type what you want to follow up on.");
  saveUpkeep(addFollowUp(upkeep, { id: createId("follow"), friendId: profileFriend.id, text: body, due: $("followUpDue").value }));
  $("followUpText").value = "";
  $("followUpDue").value = "";
  renderFollowUps(profileFriend.id);
});

$("followUpList").addEventListener("change", (event) => {
  const box = event.target.closest("[data-follow-up]");
  if (!box || !profileFriend) return;
  saveUpkeep(setFollowUpDone(upkeep, box.dataset.followUp, box.checked));
  renderFollowUps(profileFriend.id);
});

$("followUpList").addEventListener("click", (event) => {
  const button = event.target.closest("[data-remove-follow-up]");
  if (!button || !profileFriend) return;
  saveUpkeep(removeFollowUp(upkeep, button.dataset.removeFollowUp));
  renderFollowUps(profileFriend.id);
});

$("upkeepForget").addEventListener("click", () => {
  if (!profileFriend) return;
  saveUpkeep(forgetPerson(upkeep, profileFriend.id));
  fillUpkeepForm(profileFriend.id);
  showToast("Your notes about this friend are gone.");
});

$("friendProfileCalendar").addEventListener("click", () => {
  if (!profileFriend) return;
  dialogs.friendProfile.close();
  openFriendCalendar(profileFriend.id, profileFriend.name);
});

$("friendProfilePlan").addEventListener("click", () => {
  if (profileFriend) startOneOnOne(profileFriend.id);
});

$("friendRequestForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!friendStore || !ui.user || friends.busy) return;
  const field = $("friendRequestEmail");
  const reason = rejectionFor(field.value, { email: ui.user.email, phone: ui.user.phone, rows: friends.rows.filter((row) => row.requester_id === ui.user.id) });
  if (reason) {
    showToast(reason);
    return;
  }
  friends.busy = true;
  const button = $("sendFriendRequest");
  button.disabled = true;
  const recipient = recipientFor(field.value);
  const { error } = await friendStore.send({
    requesterId: ui.user.id,
    ...recipient,
    note: `${displayName()} wants to plan with you on Waddle.`,
  });
  friends.busy = false;
  button.disabled = false;
  if (error) {
    showToast(friendError(error));
    return;
  }
  field.value = "";
  await loadFriends({ force: true });
  showToast("Friend request sent.");
  notifyFriendRequest(recipient);
});

// Tells the recipient's devices (only those that turned push on). Best effort: the request is already saved.
async function notifyFriendRequest(recipient) {
  // Only when this server sends pushes at all (pushState.configured, from /api/push).
  if (!recipient || !pushState.configured) return;
  try {
    const token = await accessToken();
    if (!token) return;
    await fetch("/api/notify", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ kind: "friend-request", ...recipient }),
    });
  } catch {
    // Offline or push is off: the request still waits in the app.
  }
}

// Friend invite links (lib/invites.js). The code is hashed before it leaves the
// device; the database checks it and marks it used in one step.

function inviteResultMessage(result) {
  return INVITE_MESSAGES[result] || INVITE_MESSAGES.missing;
}

async function redeemInviteCode(code) {
  if (!supabaseClient || !ui.user) {
    sessionStorage.setItem(PENDING_INVITE_KEY, code);
    showToast(INVITE_MESSAGES["signed-out"]);
    return;
  }
  try {
    const { result, message } = await redeemFriendInvite(supabaseClient, code);
    showToast(message);
    if (result === "ok" || result === "already") await loadFriends({ force: true });
  } catch {
    showToast("That invite did not go through. Try again in a moment.");
  }
}

async function acceptPendingInvite() {
  const code = sessionStorage.getItem(PENDING_INVITE_KEY);
  if (!code || !ui.user || !supabaseClient) return;
  sessionStorage.removeItem(PENDING_INVITE_KEY);
  await redeemInviteCode(code);
}

$("makeFriendInvite").addEventListener("click", async () => {
  if (!supabaseClient || !ui.user) {
    showToast(INVITE_MESSAGES["signed-out"]);
    return;
  }
  const button = $("makeFriendInvite");
  button.disabled = true;
  try {
    const { token, expiresAt } = await createFriendInvite(supabaseClient, ui.user.id);
    $("friendInviteLink").value = inviteLinkFrom(token, window.location.origin);
    $("friendInviteOutput").hidden = false;
    $("friendInviteExpiry").hidden = false;
    $("friendInviteExpiry").textContent = `Good until ${new Date(expiresAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })}, and it works once.`;
  } catch {
    showToast("Could not make an invite. Try again in a moment.");
  } finally {
    button.disabled = false;
  }
});

$("copyFriendInvite").addEventListener("click", async () => {
  const link = $("friendInviteLink").value;
  if (!link) return;
  try {
    await navigator.clipboard.writeText(link);
    showToast("Invite link copied.");
  } catch {
    $("friendInviteLink").select();
    showToast("Press Ctrl or Cmd C to copy the link.");
  }
});

$("acceptInviteForm").addEventListener("submit", singleFlight(async (event) => {
  event.preventDefault();
  const field = $("acceptInviteField");
  const code = codeFromInput(field.value);
  if (!code) {
    showToast("That doesn't look like an invite link.");
    return;
  }
  field.value = "";
  await redeemInviteCode(code);
}, () => "submit"));

function friendError(error) {
  const message = String(error?.message || "");
  if (/duplicate key|friend_requests_live_pair|friend_requests_live_phone_pair/i.test(message)) return "You already have a request waiting for them.";
  if (/recipient_phone|recipient_email.*null|null value/i.test(message)) return "Friend requests by phone number need the latest supabase/schema.sql. Email works now.";
  if (/row-level security|permission/i.test(message)) return "Run supabase/schema.sql to enable friend requests.";
  if (/relation .* does not exist|friend_requests/i.test(message)) return "Friend requests need the latest supabase/schema.sql.";
  return "That did not go through. Try again in a moment.";
}

$("friendsPanel").addEventListener("click", (event) => {
  const view = event.target.closest("[data-view-calendar]");
  if (!view || !shareStore || !ui.user) return;
  dialogs.friends.close();
  openFriendCalendar(view.dataset.viewCalendar, view.dataset.friendName || "Your friend");
});

$("friendsPanel").addEventListener("click", (event) => {
  const profileButton = event.target.closest("[data-view-profile]");
  if (profileButton) {
    dialogs.friends.close();
    openFriendProfile(profileButton.dataset.viewProfile);
  }
});

$("friendsPanel").addEventListener("click", (event) => {
  const button = event.target.closest("[data-one-on-one]");
  if (!button || !ui.user) return;
  button.disabled = true;
  startOneOnOne(button.dataset.oneOnOne).finally(() => (button.disabled = false));
});

$("friendsPanel").addEventListener("click", async (event) => {
  const target = event.target.closest("[data-accept], [data-decline], [data-withdraw], [data-add-friend]");
  if (!target || !friendStore || !ui.user || friends.busy) return;
  friends.busy = true;
  target.disabled = true;

  const { accept, decline, withdraw, addFriend } = target.dataset;
  let error = null;
  if (accept || decline) {
    ({ error } = await friendStore.respond({ id: accept || decline, accept: Boolean(accept), userId: ui.user.id }));
  } else if (withdraw) {
    ({ error } = await friendStore.withdraw(withdraw));
  } else if (addFriend) {
    await addFriendToGroup(addFriend);
  }

  friends.busy = false;
  if (error) {
    target.disabled = false;
    showToast(friendError(error));
    return;
  }
  if (!addFriend) await loadFriends({ force: true });
  if (accept) showToast("You're now friends.");
  else if (decline) showToast("Request declined.");
  else if (withdraw) showToast("Request withdrawn.");
});

/** Puts a friend in this workspace as a pending member they can claim. */
async function addFriendToGroup(rowId) {
  const row = friends.rows.find((entry) => entry.id === rowId);
  if (!row) return;
  const party = describeParty(row, { userId: ui.user?.id, profiles: friends.profiles });
  const existing = findMemberForParty(session.state.members, party);
  await mutate(
    (draft) => {
      const already = findMemberForParty(draft.members, party);
      if (already) {
        // Somebody already added them by hand: link that row to the account
        // rather than leaving two copies of the same person in the group.
        linkMemberToParty(already, party);
        return;
      }
      draft.members.push({
        id: createId("member"),
        name: party.name,
        initials: initialsFor(party.name),
        palette: AVATAR_PALETTES[draft.members.length % AVATAR_PALETTES.length],
        ...(party.id ? { userId: party.id } : {}),
        ...(party.email ? { email: normalizeEmail(party.email) } : {}),
        pending: true,
        weekly: [],
        busy: [],
        updatedAt: new Date().toISOString(),
      });
    },
    { note: `${party.name} was added` }
  );
  renderSavedPeople();
  showToast(
    existing
      ? `${existing.name} was already here — now linked to their account.`
      : `${party.name} added — they'll see this group when they sign in.`
  );
}

$("managePeople").addEventListener("click", () => {
  renderSavedPeople();
  openDialog(dialogs.people);
});

for (const tab of document.querySelectorAll(".people-tab")) {
  tab.addEventListener("click", () => {
    // Friends live on their own page now, since they don't need a group.
    if (tab.dataset.peopleTab === "friends") {
      openFriends();
      return;
    }
    for (const item of document.querySelectorAll(".people-tab")) item.classList.remove("active");
    tab.classList.add("active");
    $("friendForm").hidden = tab.dataset.peopleTab !== "friend";
    $("groupForm").hidden = tab.dataset.peopleTab !== "group";
  });
}

$("friendForm").addEventListener("submit", singleFlight(async (event) => {
  event.preventDefault();
  const name = $("friendName").value.trim();
  const email = $("friendEmail").value.trim();
  if (!name) return;
  const clash = session.state.members.find(
    (member) =>
      member.name.toLowerCase() === name.toLowerCase() ||
      (email && normalizeEmail(member.email) === normalizeEmail(email))
  );
  if (clash) {
    showToast(`${clash.name} is already in this group.`);
    return;
  }
  await mutate(
    (draft) => {
      draft.members.push({
        id: createId("member"),
        name,
        initials: initialsFor(name),
        palette: AVATAR_PALETTES[draft.members.length % AVATAR_PALETTES.length],
        ...(email ? { email } : {}),
        pending: true,
        weekly: [],
        busy: [],
        updatedAt: new Date().toISOString(),
      });
    },
    { note: `${name} was added` }
  );
  event.target.reset();
  renderSavedPeople();
  await shareInvite(`${name} added.`);
}, () => "submit"));

$("groupForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const name = $("groupName").value.trim();
  if (!name) return;
  await mutate((draft) => {
    draft.name = name;
  }, { note: `Group renamed to ${name}` });
  renderSavedPeople();
  showToast("Group name saved.");
});

async function removeMember(id) {
  const member = session.state.members.find((entry) => entry.id === id);
  if (!member || id === memberId) return;
  if (session.slug !== DEMO_SLUG && session.state.ownerId && session.state.ownerId !== ui.user?.id) {
    showToast("Only a group manager can remove another member.");
    return;
  }
  if (!window.confirm(`Remove ${member.name} from this group?`)) return;
  if (member.guest) {
    // The server removes a guest, their pass and their votes together.
    const { ok, payload } = await workspaceAction({ action: "guest-remove", memberId: id });
    renderSavedPeople();
    showToast(ok ? `${member.name} removed, with their votes.` : payload.error || "Couldn't remove them.");
    return;
  }
  const saved = await mutate(
    (draft) => {
      draft.members = draft.members.filter((entry) => entry.id !== id);
      for (const idea of draft.ideas) idea.votes = idea.votes.filter((vote) => vote !== id);
    },
    { note: `${member.name} was removed` }
  );
  renderSavedPeople();
  if (saved || session.slug === DEMO_SLUG) showToast(`${member.name} removed from this group.`);
}

$("savedPeople").addEventListener("click", (event) => {
  const button = event.target.closest("[data-remove-member]");
  if (button) removeMember(button.dataset.removeMember);
});

$("peopleGrid").addEventListener("click", (event) => {
  const remove = event.target.closest("[data-remove-member]");
  if (remove) {
    removeMember(remove.dataset.removeMember);
    return;
  }
  if (event.target.closest("#addPerson")) {
    renderSavedPeople();
    openDialog(dialogs.people);
  }
});

$("peopleGrid").addEventListener("keydown", (event) => {
  if ((event.key === "Enter" || event.key === " ") && event.target.closest("#addPerson")) {
    event.preventDefault();
    renderSavedPeople();
    openDialog(dialogs.people);
  }
});

/* Ideas */

function openIdeaDialog(idea) {
  ui.editingIdeaId = idea?.id || null;
  $("ideaDialogEyebrow").textContent = idea ? "EDIT IDEA" : "NEW IDEA";
  $("ideaDialogTitle").textContent = idea ? "Tweak this idea." : "What sounds good?";
  $("ideaTitle").value = idea?.title || "";
  $("ideaDescription").value = idea?.description || "";
  $("ideaLocation").value = idea?.location || "";
  $("ideaTag").value = idea?.tag || "";
  $("ideaStyle").innerHTML = IDEA_STYLES.map(
    (style) => `<option value="${style.key}"${idea?.style === style.key ? " selected" : ""}>${style.emoji} ${style.key}</option>`
  ).join("");
  previewIdeaPhoto(idea?.photo);
  $("ideaSubmit").textContent = idea ? "Save idea" : "Add idea";
  $("deleteIdea").hidden = !idea;
  openDialog(dialogs.idea);
}

$("addIdea").addEventListener("click", () => openIdeaDialog(null));

function previewIdeaPhoto(value) {
  const photo = isSafeImageDataUrl(value, IDEA_PHOTO_MAX_LENGTH) ? value : "";
  $("ideaPhotoData").value = photo;
  $("ideaPhotoPreview").style.backgroundImage = photo ? `url("${photo}")` : "";
  $("ideaPhotoPreview").classList.toggle("has-photo", Boolean(photo));
  $("chooseIdeaPhotoLabel").textContent = photo ? "Change photo" : "Choose a photo";
  $("removeIdeaPhoto").hidden = !photo;
}

/**
 * Crops to a 16:10 cover, scales to at most 720x450 and encodes as JPEG,
 * stepping the quality down until it fits the idea-photo cap. Returns "" when
 * even the lowest quality is too big.
 */
async function ideaPhotoFileToDataUrl(file) {
  const bitmap = await createImageBitmap(file);
  try {
    const crop = coverCrop(bitmap.width, bitmap.height, IDEA_PHOTO_WIDTH, IDEA_PHOTO_HEIGHT);
    const canvas = document.createElement("canvas");
    canvas.width = crop.width;
    canvas.height = crop.height;
    const context = canvas.getContext("2d");
    // JPEG has no transparency: see-through PNGs get a paper background, not black.
    context.fillStyle = "#fffcf8";
    context.fillRect(0, 0, crop.width, crop.height);
    context.drawImage(bitmap, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, crop.width, crop.height);
    for (const quality of [0.75, 0.6, 0.5]) {
      const dataUrl = canvas.toDataURL("image/jpeg", quality);
      if (isSafeImageDataUrl(dataUrl, IDEA_PHOTO_MAX_LENGTH)) return dataUrl;
    }
    return "";
  } finally {
    bitmap.close?.();
  }
}

$("chooseIdeaPhoto").addEventListener("click", () => $("ideaPhotoFile").click());
$("takeIdeaPhoto").addEventListener("click", () => $("ideaPhotoCamera").click());

// Both the library and the camera input (phones only) feed the same checks.
async function ideaPhotoChosen(event) {
  const [file] = event.target.files || [];
  event.target.value = "";
  if (!file) return;
  let dataUrl;
  try {
    dataUrl = await ideaPhotoFileToDataUrl(file);
  } catch {
    showToast("That photo couldn’t be read. Try a JPEG or PNG.");
    return;
  }
  if (!dataUrl) {
    showToast("That photo is too detailed to fit. Try a different one.");
    return;
  }
  previewIdeaPhoto(dataUrl);
}

$("ideaPhotoFile").addEventListener("change", ideaPhotoChosen);
$("ideaPhotoCamera").addEventListener("change", ideaPhotoChosen);

$("removeIdeaPhoto").addEventListener("click", () => previewIdeaPhoto(""));

/* Ideas from "Need ideas?" and "Happening near you" (src/islands/IdeaSuggestions.tsx) */

/** Adds a suggested activity or event as an idea with your vote on it. Returns whether it was added. */
provide("addIdea", singleFlight(async ({ title, description = "", location = "", tag = "" }) => {
  if (session.guest || !String(title || "").trim()) return false;
  const fields = { title: String(title).trim().slice(0, 80), description: String(description).slice(0, 280), location: String(location).slice(0, 80), tag: String(tag).toUpperCase().slice(0, 24) };
  if (session.state.ideas.some((idea) => idea.title.toLowerCase() === fields.title.toLowerCase())) {
    showToast("That's already one of your ideas.");
    return false;
  }
  const apply = (draft) => {
    draft.ideas.push({ ...fields, id: createId("idea"), votes: [memberId], createdAt: new Date().toISOString() });
  };
  if (!nextStateFrom(session.state, apply)) {
    showToast(TOO_LARGE_MESSAGE);
    return false;
  }
  await mutate(apply, { note: `New idea: ${fields.title}` });
  showToast("Idea added — your vote is on it.");
  return true;
}));

/** Where the group usually meets: shared with the group, used only to look up events. */
provide("setCity", async (city) => {
  if (session.guest) return;
  await mutate((draft) => {
    draft.settings.city = String(city || "").trim().slice(0, 60);
  }, { note: city ? `Events near ${city}` : "City cleared" });
});

/** Events near the group's city for the next two weeks: { configured, events } or { error }. */
provide("loadEvents", async (city) => {
  const token = await accessToken();
  try {
    const from = new Date();
    const to = new Date(from.getTime() + 14 * 86400000);
    const query = new URLSearchParams({ kind: "events", city, from: from.toISOString(), to: to.toISOString() });
    const response = await fetch(`/api/calendar?${query}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
    const payload = await response.json().catch(() => ({}));
    return response.ok ? payload : { error: payload.error || "Couldn't load events right now." };
  } catch {
    return { error: "Couldn't load events right now." };
  }
});

$("ideaForm").addEventListener("submit", singleFlight(async (event) => {
  event.preventDefault();
  const fields = {
    title: $("ideaTitle").value.trim(),
    description: $("ideaDescription").value.trim(),
    location: $("ideaLocation").value.trim(),
    tag: $("ideaTag").value.trim().toUpperCase(),
    style: $("ideaStyle").value,
  };
  if (!fields.title) return;
  const photo = $("ideaPhotoData").value;
  const editingId = ui.editingIdeaId;
  const apply = (draft) => {
    if (editingId) {
      const idea = draft.ideas.find((entry) => entry.id === editingId);
      if (!idea) return;
      Object.assign(idea, fields);
      if (photo) idea.photo = photo;
      else delete idea.photo;
      return;
    }
    draft.ideas.push({ ...fields, ...(photo ? { photo } : {}), id: createId("idea"), votes: [memberId], createdAt: new Date().toISOString() });
  };
  // Checked here too so the dialog, and the chosen photo, stay open.
  if (!nextStateFrom(session.state, apply)) {
    showToast(TOO_LARGE_MESSAGE);
    return;
  }
  await mutate(apply, { note: editingId ? `Idea updated: ${fields.title}` : `New idea: ${fields.title}` });
  dialogs.idea.close();
  showToast(editingId ? "Idea updated." : "Idea added — your vote is on it.");
}, () => "submit"));

$("deleteIdea").addEventListener("click", async () => {
  const id = ui.editingIdeaId;
  if (!id) return;
  const idea = session.state.ideas.find((entry) => entry.id === id);
  await mutate((draft) => {
    draft.ideas = draft.ideas.filter((entry) => entry.id !== id);
  }, { note: `Idea removed: ${idea?.title || ""}` });
  dialogs.idea.close();
  showToast("Idea removed.");
});

$("ideaGrid").addEventListener("click", async (event) => {
  const edit = event.target.closest("[data-edit-idea]");
  if (edit) {
    openIdeaDialog(session.state.ideas.find((idea) => idea.id === edit.dataset.editIdea));
    return;
  }
  const planIdea = event.target.closest("[data-plan-idea]");
  if (planIdea) {
    const idea = session.state.ideas.find((entry) => entry.id === planIdea.dataset.planIdea);
    if (!idea || !openPlanDialog(null)) return;
    $("planActivity").value = idea.title;
    $("planLocation").value = idea.location || "";
    return;
  }
  const vote = event.target.closest("[data-vote-idea]");
  if (!vote) return;
  const id = vote.dataset.voteIdea;
  const idea = session.state.ideas.find((entry) => entry.id === id);
  const adding = !hasVoted(idea, memberId);
  await mutate((draft) => {
    const target = draft.ideas.find((entry) => entry.id === id);
    if (!target) return;
    target.votes = adding
      ? [...new Set([...target.votes, memberId])]
      : target.votes.filter((entry) => entry !== memberId);
  });
  showToast(adding ? "Vote added." : "Vote removed.");
});

/* Settings */

const hourOptions = (selected) =>
  Array.from({ length: 25 }, (_, hour) => `<option value="${hour}"${hour === selected ? " selected" : ""}>${hour === 24 ? "Midnight" : formatHour(hour)}</option>`).join("");

/* Style (per device): Pebble Pop, Ice Clear, Night Out, or Classic. Looks only; what anyone can see never changes.
   Colour and Appearance belong to Classic, so they show only there. */

let style = currentStyle();

function currentStyle() {
  try {
    return normalizeStyle(window.localStorage.getItem(STORAGE.style));
  } catch {
    return normalizeStyle(null);
  }
}

function applyStyle(id, { animate = false } = {}) {
  style = normalizeStyle(id);
  try {
    window.localStorage.setItem(STORAGE.style, style);
  } catch {
    /* Private mode: the choice lasts for this visit only. */
  }
  for (const option of $("stylePicker").children) option.setAttribute("aria-checked", String(option.dataset.style === style));
  $("classicOptions").hidden = style !== "classic";
  const paint = () => {
    document.documentElement.dataset.style = style;
    applyPalette(currentPalette());
    paintTheme();
  };
  const calm = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  if (animate && !calm && document.startViewTransition) document.startViewTransition(paint);
  else paint();
}

$("stylePicker").innerHTML = STYLES.map(
  (option) =>
    `<button type="button" class="style-option" role="radio" aria-checked="false" data-style="${option.id}"><span class="look-preview" data-look="${option.id}" aria-hidden="true"><span class="look-preview-bar"></span><span class="look-preview-card"><span class="look-preview-title"></span><span class="look-preview-line"></span><span class="look-preview-btn"></span></span></span><span><strong>${escapeHtml(option.name)}</strong><small>${escapeHtml(option.blurb)}</small></span></button>`
).join("");
$("stylePicker").addEventListener("click", (event) => {
  const option = event.target.closest("[data-style]");
  if (option) applyStyle(option.dataset.style, { animate: true });
});

/* Colour palette (per device, Classic only) */

function currentPalette() {
  try {
    return normalizePalette(window.localStorage.getItem(STORAGE.palette));
  } catch {
    return normalizePalette(null);
  }
}

function applyPalette(id) {
  const palette = normalizePalette(id);
  if (style === "classic") document.documentElement.dataset.palette = palette;
  else delete document.documentElement.dataset.palette;
  try {
    window.localStorage.setItem(STORAGE.palette, palette);
  } catch {
    /* Private mode: the choice lasts for this visit only. */
  }
  for (const swatch of $("palettePicker").children) swatch.setAttribute("aria-checked", String(swatch.dataset.palette === palette));
}

$("palettePicker").innerHTML = PALETTES.map(
  (palette) => `<button type="button" class="palette-swatch" role="radio" aria-checked="false" data-palette="${palette.id}"><i style="background:${palette.color}"></i>${escapeHtml(palette.name)}</button>`
).join("");
$("palettePicker").addEventListener("click", (event) => {
  const swatch = event.target.closest("[data-palette]");
  if (swatch) applyPalette(swatch.dataset.palette);
});
applyPalette(currentPalette());

/* Appearance (per device): Auto follows the system setting, Light and Dark force it. */

const systemDark = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
let appearance = currentAppearance();

function currentAppearance() {
  try {
    return normalizeAppearance(window.localStorage.getItem(STORAGE.appearance));
  } catch {
    return normalizeAppearance(null);
  }
}

function paintTheme() {
  const theme = themeForStyle(style, resolveTheme(appearance, Boolean(systemDark?.matches)));
  document.documentElement.dataset.theme = theme;
  document.querySelector("meta[name=theme-color]")?.setAttribute("content", styleThemeColor(style, THEME_COLORS[theme]));
}

function applyAppearance(id, { animate = false } = {}) {
  appearance = normalizeAppearance(id);
  try {
    window.localStorage.setItem(STORAGE.appearance, appearance);
  } catch {
    /* Private mode: the choice lasts for this visit only. */
  }
  for (const option of $("appearancePicker").children) option.setAttribute("aria-checked", String(option.dataset.appearance === appearance));
  const changes = themeForStyle(style, resolveTheme(appearance, Boolean(systemDark?.matches))) !== document.documentElement.dataset.theme;
  const calm = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  if (animate && changes && !calm && document.startViewTransition) document.startViewTransition(paintTheme);
  else paintTheme();
}

$("appearancePicker").innerHTML = APPEARANCES.map(
  (option) => `<button type="button" class="palette-swatch" role="radio" aria-checked="false" data-appearance="${option.id}"><i><svg class="icon" aria-hidden="true"><use href="#${option.icon}"/></svg></i>${escapeHtml(option.name)}</button>`
).join("");
$("appearancePicker").addEventListener("click", (event) => {
  const option = event.target.closest("[data-appearance]");
  if (option) applyAppearance(option.dataset.appearance, { animate: true });
});
systemDark?.addEventListener?.("change", paintTheme);
applyAppearance(appearance);
applyStyle(style);

$("settingsButton").addEventListener("click", () => {
  const config = settings();
  $("settingWorkspaceName").value = session.state.name;
  const pair = groupKind() === "pair";
  $("settingGroupKind").value = pair ? "friends" : groupKind();
  // Only the owner can turn an organization back into a friends group (the server checks too).
  const pinned = groupKind() === "organization" && Boolean(session.state.ownerId) && session.state.ownerId !== ui.user?.id;
  $("settingGroupKind").disabled = pinned;
  $("groupKindHint").textContent = pinned
    ? "Only the group's owner can change an organization's type."
    : "An organization, club, team or workplace never sees event names or places, only when people are free.";
  for (const id of ["settingGroupKind", "groupKindHint"]) $(id).hidden = pair;
  $("settingGroupKind").previousElementSibling.hidden = pair;
  $("settingWeekStart").value = String(config.weekStartsOn);
  $("settingMinWindow").innerHTML = [1, 2, 3, 4, 6]
    .map((hours) => `<option value="${hours}"${hours === config.minWindowHours ? " selected" : ""}>${hours} hour${hours === 1 ? "" : "s"}</option>`)
    .join("");
  $("settingDayStart").innerHTML = hourOptions(config.dayStart);
  $("settingDayEnd").innerHTML = hourOptions(config.dayEnd);
  $("settingLocked").checked = config.locked;
  $("settingLocked").disabled = !ui.user;
  $("lockHint").textContent = ui.user
    ? "Locked workspaces accept edits from you and any signed-in member."
    : "Sign in with Google first — locking needs an account so you do not lock yourself out.";
  $("timezoneNote").textContent = `Times are shown in ${timeZoneLabel()} (${timeZoneOffsetLabel()}). Workspace link: ${inviteUrl()}`;
  openDialog(dialogs.settings);
});

$("settingsForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const dayStart = Number($("settingDayStart").value);
  const dayEnd = Number($("settingDayEnd").value);
  if (dayEnd <= dayStart) {
    showToast("The day has to end after it starts.");
    return;
  }
  const name = $("settingWorkspaceName").value.trim() || session.state.name;
  const locked = $("settingLocked").checked && Boolean(ui.user);
  const kind = groupKind() === "pair" ? "pair" : $("settingGroupKind").value;
  const kindChanged = kind !== groupKind();
  await mutate(
    (draft) => {
      draft.name = name;
      // Organization: normalizeWorkspaceState also turns event details off
      // and strips every name and place already saved.
      draft.kind = kind;
      draft.settings = {
        weekStartsOn: Number($("settingWeekStart").value),
        dayStart,
        dayEnd,
        minWindowHours: Number($("settingMinWindow").value),
        locked,
      };
      if (locked && ui.user) {
        draft.ownerId = draft.ownerId || ui.user.id;
        const member = draft.members.find((entry) => entry.id === memberId);
        if (member) member.userId = ui.user.id;
      }
    },
    { note: kindChanged ? (kind === "organization" ? "Now an organization group: free and busy only" : "Now a friends group") : "Settings updated" }
  );
  dialogs.settings.close();
  showToast(kindChanged && kind === "organization" ? "Saved. This group now only ever shows free and busy." : "Settings saved.");
});

$("exportWorkspace").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify({ slug: session.slug, ...session.state }, null, 2)], { type: "application/json" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `${session.slug}-waddle.json`;
  link.click();
  URL.revokeObjectURL(link.href);
  showToast("Workspace exported.");
});

$("resetLocal").addEventListener("click", () => {
  // The calendar links go, and so do the events imported from them (names included).
  for (const key of [STORAGE.cache(session.slug), STORAGE.member, STORAGE.profile, STORAGE.sources, STORAGE.googleHealth, STORAGE.myEvents, STORAGE.seen(session.slug), STORAGE.guest(session.slug)]) {
    window.localStorage.removeItem(key);
  }
  clearGoogleToken();
  showToast("This device is reset. Reloading…");
  window.setTimeout(() => window.location.reload(), 900);
});

/* Activity */

// A notice is about the plan, so picking one goes to it.
$("noticeList").addEventListener("click", (event) => {
  const notice = event.target.closest("[data-notice]");
  if (!notice) return;
  $("activityDialog").close();
  if (notice.dataset.plan) {
    ui.planId = notice.dataset.plan;
    renderPlan();
  }
  const section = $("tentativePlanSection");
  if (!section.hidden) section.scrollIntoView({ behavior: "smooth", block: "start" });
});

$("activityButton").addEventListener("click", () => {
  const notices = myNotices();
  const seenNotices = new Set(readJson(STORAGE.noticesSeen(session.slug), []));
  $("noticeSection").hidden = !notices.length;
  $("noticeList").innerHTML = notices
    .map((item) => `<button type="button" class="notice-row ${escapeAttribute(item.kind)}${seenNotices.has(item.id) ? "" : " unseen"}" data-notice="${escapeAttribute(item.kind)}" data-plan="${escapeAttribute(item.planId || "")}"><strong>${escapeHtml(item.title)}</strong><small>${escapeHtml(item.body)}</small></button>`)
    .join("");
  writeJson(STORAGE.noticesSeen(session.slug), [...new Set([...seenNotices, ...notices.map((item) => item.id)])].slice(-100));
  renderPushCard();
  loadPushState().then(renderPushCard);
  const entries = session.state.activity;
  $("activityList").innerHTML = entries.length
    ? entries
        .map((entry) => `<div class="activity-row"><strong>${escapeHtml(entry.message)}</strong><small>${escapeHtml(formatRelative(entry.at))}</small></div>`)
        .join("")
    : '<p class="form-hint">Nothing has changed yet.</p>';
  if (entries[0]) window.localStorage.setItem(STORAGE.seen(session.slug), entries[0].at);
  renderActivityBadge();
  openDialog(dialogs.activity);
});

/* Announcing moments to the group, and nudging people who haven't voted */

/**
 * Tells the server something happened so it can send push notifications
 * (api/notify.js). Signed-in members only; the server checks the claim
 * against the saved group. Returns { ok, payload } or null when not sent.
 */
async function announce(kind, planId = currentPlan()?.id) {
  if (!ui.user || session.guest || !session.persisted) return null;
  const token = await accessToken();
  if (!token) return null;
  try {
    const response = await fetch("/api/notify", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ slug: session.slug, kind, ...(planId ? { planId } : {}) }),
    });
    return { ok: response.ok, payload: await response.json().catch(() => ({})) };
  } catch {
    return null;
  }
}

/** "Nudge people who haven't voted": only for whoever proposed the plan, once per 12 hours. */
function nudgeModel(plan) {
  const mine = Boolean(plan && !plan.chosen && plan.createdBy === memberId && ui.user && !session.guest && session.persisted);
  if (!mine) return null;
  const waiting = membersWithoutVote(session.state, plan).length;
  const next = nextNudgeAt(plan);
  return {
    disabled: Boolean(next) || !waiting,
    text: next
      ? `Nudged · you can nudge again ${new Date(next).toDateString() === new Date().toDateString() ? "at" : `${formatDayStamp(next)},`} ${formatClock(next)}`
      : waiting
        ? `Nudge people who haven't voted (${waiting})`
        : "Everyone has voted",
  };
}

provide("nudge", async () => {
  const result = await announce("nudge", currentPlan()?.id);
  if (!result) {
    renderPlan();
    showToast("Sign in to nudge people.");
    return;
  }
  if (result.payload.state) {
    session.state = normalizeWorkspaceState(result.payload.state);
    session.rev = result.payload.rev || session.rev;
    writeJson(STORAGE.cache(session.slug), session.state);
    render();
  } else renderPlan();
  if (!result.ok) {
    showToast(result.payload.error || "Couldn't nudge right now.");
    return;
  }
  const count = result.payload.waiting || 0;
  const pushed = result.payload.sent ? ` ${result.payload.sent} got a notification.` : "";
  showToast(`Nudged ${count} ${count === 1 ? "person" : "people"}: they'll see it in the bell.${pushed}`);
});

/* Push notifications: opt-in from the bell, never asked on page load */

const pushState = { configured: false, publicKey: null, subscribed: false, weekly: false, endpoint: null, busy: false, loaded: false };

function pushSupportHere() {
  return pushSupport({
    hasServiceWorker: "serviceWorker" in navigator,
    hasPushManager: "PushManager" in window,
    hasNotification: "Notification" in window,
    standalone: isStandalone(),
    ios: isIos(navigator.userAgent, navigator.maxTouchPoints),
  });
}

async function pushRegistration({ create = false } = {}) {
  if (!("serviceWorker" in navigator)) return null;
  let registration = await navigator.serviceWorker.getRegistration("/");
  if (!registration && create) registration = await navigator.serviceWorker.register("/sw.js");
  if (registration && create) await navigator.serviceWorker.ready;
  return registration || null;
}

async function loadPushState() {
  try {
    const answer = await (await fetch("/api/push")).json();
    pushState.configured = answer.configured === true;
    pushState.publicKey = answer.publicKey || null;
  } catch {
    pushState.configured = false;
  }
  pushState.subscribed = false;
  if (pushState.configured && ui.user && pushSupportHere().supported) {
    try {
      const subscription = await (await pushRegistration())?.pushManager.getSubscription();
      if (subscription) {
        pushState.endpoint = subscription.endpoint;
        const token = await accessToken();
        const answer = await (await fetch(`/api/push?endpoint=${encodeURIComponent(subscription.endpoint)}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} })).json();
        pushState.subscribed = answer.subscribed === true;
        pushState.weekly = answer.weekly === true;
      }
    } catch {
      /* No worker yet: it just reads as off. */
    }
  }
  pushState.loaded = true;
}

function renderPushCard() {
  const card = $("pushCard");
  card.hidden = !pushState.loaded || !pushState.configured;
  if (card.hidden) return;
  const button = $("pushToggle");
  const support = pushSupportHere();
  const say = (title, detail, action) => {
    $("pushTitle").textContent = title;
    $("pushDetail").textContent = detail;
    button.hidden = !action;
    button.dataset.action = action?.key || "";
    button.textContent = action?.label || "";
    button.disabled = pushState.busy;
  };
  $("weeklyRow").hidden = true;
  if (!ui.user) {
    say("Get a nudge when plans change", "Sign in to get notifications on this device: new plans, the chosen time, and a reminder an hour before.", { key: "signin", label: "Sign in" });
  } else if (!support.supported) {
    say("Notifications", support.reason === "ios-home-screen"
      ? "On iPhone, add Waddle to your Home Screen first (Share, then Add to Home Screen), then turn notifications on here."
      : "This browser can't show notifications from Waddle.", null);
  } else if (pushState.subscribed) {
    say("Notifications are on", "New plans, the chosen time, nudges, and a reminder an hour before a plan starts.", { key: "off", label: "Turn off" });
    $("weeklyRow").hidden = false;
    $("weeklyToggle").checked = pushState.weekly;
  } else if ("Notification" in window && Notification.permission === "denied") {
    say("Notifications are blocked", "Your browser blocks notifications from Waddle. Allow them in its site settings, then come back here.", null);
  } else {
    say("Turn on notifications", "Get a nudge on this device when a plan is proposed, when a time is chosen, and an hour before it starts.", { key: "on", label: "Turn on" });
  }
}

async function savePushSubscription({ subscription = null, weekly = false } = {}) {
  let json = subscription;
  if (!json) json = (await (await pushRegistration())?.pushManager.getSubscription())?.toJSON();
  if (!json) return false;
  const token = await accessToken();
  const response = await fetch("/api/push", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ subscription: json, weekly }),
  });
  const answer = await response.json().catch(() => ({}));
  if (!response.ok) {
    showToast(answer.error || "Couldn't save that. Try again in a moment.");
    return false;
  }
  pushState.subscribed = true;
  pushState.weekly = answer.weekly === true;
  return true;
}

async function enablePush() {
  if (!pushState.publicKey) return;
  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    showToast("Notifications weren't allowed, so nothing changed.");
    return;
  }
  try {
    const registration = await pushRegistration({ create: true });
    const subscription = (await registration.pushManager.getSubscription())
      || (await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(pushState.publicKey) }));
    pushState.endpoint = subscription.endpoint;
    if (await savePushSubscription({ subscription: subscription.toJSON(), weekly: pushState.weekly })) showToast("Notifications are on for this device.");
  } catch {
    showToast("This browser couldn't turn notifications on. Try again, or from the home screen app.");
  }
}

async function disablePush() {
  const subscription = await (await pushRegistration())?.pushManager.getSubscription().catch(() => null);
  const endpoint = subscription?.endpoint || pushState.endpoint;
  if (endpoint) {
    const token = await accessToken();
    await fetch("/api/push", {
      method: "DELETE",
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ endpoint }),
    }).catch(() => {});
  }
  await subscription?.unsubscribe().catch(() => {});
  pushState.subscribed = false;
  showToast("Notifications are off for this device.");
}

$("pushToggle").addEventListener("click", async () => {
  const action = $("pushToggle").dataset.action;
  if (action === "signin") {
    dialogs.activity.close();
    if (session.guest) openSignInUpsell();
    else openDialog(dialogs.account);
    return;
  }
  pushState.busy = true;
  renderPushCard();
  try {
    if (action === "off") await disablePush();
    else await enablePush();
  } finally {
    pushState.busy = false;
    renderPushCard();
  }
});

$("weeklyToggle").addEventListener("change", async (event) => {
  const wanted = event.target.checked;
  if (await savePushSubscription({ weekly: wanted })) {
    showToast(wanted ? "You'll get \u201cWho's free this weekend?\u201d on Thursdays." : "No more weekly nudge.");
  } else event.target.checked = !wanted;
});

/* My calendar and who sees what */

/** Small stable fingerprint, so an unchanged share is not re-uploaded. */
function fingerprint(text) {
  let hash = 5381;
  for (let index = 0; index < text.length; index += 1) hash = ((hash << 5) + hash + text.charCodeAt(index)) | 0;
  return `${text.length}:${hash >>> 0}`;
}

/** Saves your choices here, and (signed in) to your account so other devices get them. */
function saveSharing(next, { stamp = true } = {}) {
  sharing = normalizeSharing(stamp ? { ...next, updatedAt: new Date().toISOString() } : next);
  writeJson(STORAGE.sharing, sharing);
  if (stamp) scheduleSharingUpload();
}

let sharingUploadTimer = null;
function scheduleSharingUpload() {
  clearTimeout(sharingUploadTimer);
  sharingUploadTimer = setTimeout(uploadSharing, 800);
}

// The account's copy of your choices, as this device last had it in step: undefined until it has been loaded, then
// the copy (or null when the account had none). Only settings changed here are sent (see mergeSharingEdits).
let sharingBase;
async function uploadSharing() {
  if (!sharingSettingsStore || !ui.user || !sharing.updatedAt || sharingBase === undefined) return;
  const result = await pushSharing(sharingSettingsStore, ui.user.id, sharing, sharingBase);
  sharingBase = result.base;
  if (result.error) return console.warn("Sharing choices not synced:", result.error.message);
  if (JSON.stringify(result.sharing) !== JSON.stringify(sharing)) await applySharing(result.sharing);
}

/**
 * Brings this device and your account into line: whichever copy was saved
 * last wins, and everything published from it is refreshed.
 */
async function loadRemoteSharing() {
  if (!sharingSettingsStore || !ui.user) return;
  const { data, error } = await sharingSettingsStore.load(ui.user.id);
  if (error) return;
  const remote = data ? { ...data.settings, updatedAt: data.settings?.updatedAt || data.updated_at } : null;
  sharingBase = remote ? normalizeSharing(remote) : null;
  const { sharing: merged, from } = mergeSharing(sharing, remote);
  if (from === "local") {
    if (sharing.updatedAt && remote?.updatedAt !== sharing.updatedAt) uploadSharing();
    return;
  }
  await applySharing(merged);
}

/** Makes `merged` this device's choices and refreshes everything published from them. */
async function applySharing(merged) {
  const hiddenChanged = JSON.stringify(merged.hidden) !== JSON.stringify(sharing.hidden) || merged.salt !== sharing.salt;
  const changed = JSON.stringify(merged) !== JSON.stringify(sharing);
  saveSharing(merged, { stamp: false });
  if (!changed) return;
  await refreshHiddenKeys();
  renderMyCalendar();
  schedulePublish();
  if (hiddenChanged || session.state.privacy === "details") await republishToGroup();
  await syncBlockedToGroup();
}

async function refreshHiddenKeys() {
  hiddenKeys = await resolveHidden(sharing, allMyEvents().map((event) => event.title));
  return hiddenKeys;
}

function acceptedFriends() {
  if (!ui.user || !friends.loaded) return [];
  return friendGroups()
    .friends.map((row) => ({ row, party: describeParty(row, { userId: ui.user.id, profiles: friends.profiles }) }))
    .filter((entry) => entry.party.id);
}

let publishTimer = null;
function schedulePublish() {
  clearTimeout(publishTimer);
  publishTimer = setTimeout(() => {
    publishToFriends();
    // Your booking link keeps the same busy times closed (times only).
    bookingOwner?.publishBusy();
  }, 600);
}

/**
 * Gives each friend exactly what their level allows: one row per friend,
 * rewritten only when it changes, and deleted for anyone set to "Nothing".
 */
let grantTimer = null;

async function publishToFriends() {
  if (!shareStore || !ui.user || !friends.loaded) return;
  const ownerId = ui.user.id;
  const published = readJson(STORAGE.published, {});
  const mine = published[ownerId] || {};
  await refreshHiddenKeys();
  const range = syncRange();
  // Always-busy hours read as plain busy time, whatever the friend's level.
  const events = [...withoutHidden(allMyEvents(), hiddenKeys), ...blockedEvents(sharing.blocked, range.from, range.to)];
  const now = new Date();
  let failed = false;
  for (const { party } of acceptedFriends()) {
    // A temporary share sends the fuller view plus what they fall back to;
    // the database switches between them on time.
    const grant = activeGrant(sharing, party.id, now);
    const base = eventsForLevel(events, baseLevelForFriend(sharing, party.id), sharing);
    const payload = grant ? eventsForLevel(events, grant.level, sharing) : base;
    const options = grant ? { fallback: base, expires: grant.until } : {};
    const print = payload === null ? "none" : fingerprint(JSON.stringify([payload, options]));
    if (mine[party.id] === print) continue;
    const { error } = payload === null ? await shareStore.revoke(ownerId, party.id) : await shareStore.publish(party.id, payload, options);
    if (error) {
      failed = true;
      continue;
    }
    mine[party.id] = print;
  }
  published[ownerId] = mine;
  writeJson(STORAGE.published, published);
  if (failed) showToast("Some friends' calendar views could not be updated. They'll retry next time.");

  // Tidy up when the next temporary share ends (the database already stopped showing it).
  clearTimeout(grantTimer);
  const next = Math.min(...sharing.grants.map((grant) => new Date(grant.until).getTime()).filter((time) => time > Date.now()));
  if (Number.isFinite(next)) {
    grantTimer = setTimeout(() => {
      saveSharing(sharing, { stamp: false });
      renderMyCalendar();
      schedulePublish();
    }, Math.min(next - Date.now() + 1000, 2 ** 31 - 1));
  }
}

function myWeek() {
  const base = startOfWeek(addDays(new Date(), ui.myWeekOffset * 7), settings().weekStartsOn);
  return buildWeek(base, { today: new Date() });
}

function eventTimeLabel(event, day) {
  if (event.allDay) return "All day";
  const start = new Date(event.start);
  const end = new Date(event.end);
  const dayStart = new Date(day.date);
  dayStart.setHours(0, 0, 0, 0);
  const startsToday = start >= dayStart;
  const endsToday = end <= addDays(dayStart, 1);
  if (!startsToday && !endsToday) return "All day";
  if (!startsToday) return `Until ${formatClock(end)}`;
  if (!endsToday) return `From ${formatClock(start)}`;
  return `${formatClock(start)} – ${formatClock(end)}`;
}

/** The level the "Preview as" picker stands for, or null for your own view. */
function previewLevel() {
  const choice = ui.previewAs;
  if (choice === "me") return null;
  if (choice === "friends") return sharing.friends;
  if (choice === "groups") return session.state.privacy === "details" ? sharing.groups : "busy";
  return levelForFriend(sharing, choice);
}

function agendaMarkup(week, events, { owner = true, emptyText }) {
  return week
    .map((day) => {
      const dayEvents = eventsOnDay(events, day.date);
      const items = dayEvents.length
        ? dayEvents
            .map((event) => {
              const title = event.title || "Busy";
              const time = eventTimeLabel(event, day);
              if (!owner || !event.title) {
                return `<li class="agenda-event${event.title ? "" : " is-busy"}"><span class="agenda-time">${escapeHtml(time)}</span><strong>${escapeHtml(title)}</strong></li>`;
              }
              const picked = isPicked(sharing, event.title);
              const hidden = isHidden(hiddenKeys, event.title);
              const state = hidden ? "Private: hidden from everyone" : picked ? "Picked to share" : "Tap to pick";
              return `<li class="agenda-row${hidden ? " is-private" : ""}"><button type="button" class="agenda-event${picked && !hidden ? " is-picked" : ""}" data-pick-title="${escapeAttribute(event.title)}" aria-pressed="${picked}"${hidden ? " disabled" : ""}>
                <span class="agenda-time">${escapeHtml(time)}</span><strong>${escapeHtml(title)}</strong>
                <span class="pick-state">${state}</span></button>
                <button type="button" class="agenda-private" data-private-title="${escapeAttribute(event.title)}" aria-pressed="${hidden}" title="${hidden ? "Make visible again" : "Make private: hide from everyone"}" aria-label="${hidden ? "Make visible again" : "Make private"}: ${escapeAttribute(event.title)}">${svgIcon("lock")}</button></li>`;
            })
            .join("")
        : `<li class="agenda-empty">${escapeHtml(emptyText)}</li>`;
      return `<div class="agenda-day${day.isToday ? " today" : ""}"><div class="agenda-date"><small>${day.label}</small><strong>${day.dayOfMonth}</strong></div><ul>${items}</ul></div>`;
    })
    .join("");
}

function renderPreviewOptions() {
  const select = $("mycalPreview");
  const options = [
    ["me", "Just me (everything)"],
    ["friends", `Any friend (${LEVEL_LABELS[sharing.friends]})`],
    ["groups", "People in this group"],
    ...acceptedFriends().map(({ party }) => [party.id, party.name]),
  ];
  if (!options.some(([value]) => value === ui.previewAs)) ui.previewAs = "me";
  select.innerHTML = options
    .map(([value, label]) => `<option value="${escapeAttribute(value)}"${value === ui.previewAs ? " selected" : ""}>${escapeHtml(label)}</option>`)
    .join("");
}

function renderMyCalendar() {
  if (!$("myAgenda")) return;
  renderPreviewOptions();
  const week = myWeek();
  $("myWeekLabel").textContent = formatWeekLabel(week[0].date, week.length);
  $("myThisWeek").hidden = ui.myWeekOffset === 0;

  const events = allMyEvents();
  const level = previewLevel();
  const agenda = $("myAgenda");
  const summary = $("mycalSummary");

  if (!Object.keys(myEvents).length) {
    summary.textContent = "";
    agenda.innerHTML = `<div class="agenda-blank"><strong>Connect a calendar to see it here.</strong><p>Your events show up with their names — only you see those. You decide below what friends and groups get.</p><button class="primary-button small" type="button" data-open-calendars>Connect a calendar</button></div>`;
    return;
  }

  if (level === null) {
    const pickedCount = sharing.picked.length;
    summary.innerHTML = `Friends see: <strong>${escapeHtml(LEVEL_LABELS[sharing.friends])}</strong>${
      Object.keys(sharing.perFriend).length ? ` · ${Object.keys(sharing.perFriend).length} set individually` : ""
    } · ${pickedCount} event name${pickedCount === 1 ? "" : "s"} picked to share. Tap an event to pick or unpick it.`;
    agenda.innerHTML = agendaMarkup(week, events, { owner: true, emptyText: "Nothing on" });
    return;
  }

  if (level === "nothing") {
    summary.textContent = "";
    agenda.innerHTML = `<div class="agenda-blank"><strong>They can't see your calendar at all.</strong><p>In a group you share, they still see when you're busy, because that's how the group finds a time.</p></div>`;
    return;
  }
  const visible = eventsForLevel(withoutHidden(events, hiddenKeys), level, sharing);
  summary.innerHTML = `Previewing as they see it: <strong>${escapeHtml(LEVEL_LABELS[level])}</strong>.`;
  agenda.innerHTML = agendaMarkup(week, visible, { owner: false, emptyText: "Free" });
}

$("myPrevWeek").addEventListener("click", () => {
  ui.myWeekOffset -= 1;
  renderMyCalendar();
});
$("myNextWeek").addEventListener("click", () => {
  ui.myWeekOffset += 1;
  renderMyCalendar();
});
$("myThisWeek").addEventListener("click", () => {
  ui.myWeekOffset = 0;
  renderMyCalendar();
});
$("mycalPreview").addEventListener("change", (event) => {
  ui.previewAs = event.target.value;
  renderMyCalendar();
});

function groupCalWeek() {
  const base = startOfWeek(addDays(new Date(), ui.groupCalOffset * 7), settings().weekStartsOn);
  return buildWeek(base, { today: new Date() });
}

/**
 * What one member is doing on a day. Your own row uses your full events, which
 * only you see on your device. Everyone else goes through busyBlocksFor (their
 * sharing switch, coverage and usual week), and names and places show only when
 * the group allows event details and they chose to share that event (CLAUDE.md).
 */
function memberDayEvents(member, date) {
  if (member.id === memberId) {
    return eventsOnDay(allMyEvents(), date).map((event) => ({ ...event, hidden: isHidden(hiddenKeys, event.title) }));
  }
  const details = session.state.privacy === "details";
  const blocks = busyBlocksFor(member, date);
  if (!blocks) return null; // no calendar or usual week covers this day
  return blocks.map((block) => ({
    start: new Date(block.start).toISOString(),
    end: new Date(block.end).toISOString(),
    title: details ? block.title || "" : "",
    location: details && block.title ? block.location || "" : "",
  }));
}

function renderGroupCalendar() {
  const grid = $("groupCalGrid");
  if (!grid) return;
  const week = groupCalWeek();
  $("groupCalWeekLabel").textContent = formatWeekLabel(week[0].date, week.length);
  $("groupCalThisWeek").hidden = ui.groupCalOffset === 0;

  const dayHeads = week
    .map((day) => `<div class="gc-dayhead${day.isToday ? " today" : ""}" role="columnheader"><small>${escapeHtml(day.label)}</small><strong>${day.dayOfMonth}</strong></div>`)
    .join("");

  const rows = session.state.members
    .map((member) => {
      const isYou = member.id === memberId;
      const person = `<div class="gc-person${isYou ? " is-you" : ""}" role="rowheader"><div class="avatar ${member.palette}">${escapeHtml(member.initials)}</div><span class="gc-name">${escapeHtml(member.name)}${isYou && !/^you$/i.test(member.name.trim()) ? " <em>(you)</em>" : ""}${isNotConnected(member) ? `<small class="gc-calendar-off" title="${escapeHtml(calendarCheckDetail(member.calendarCheck))}">${escapeHtml(calendarCheckLabel(member.calendarCheck))}</small>` : ""}</span></div>`;
      const cells = week
        .map((day) => {
          const today = day.isToday ? " today" : "";
          if (member.pending) return `<div class="gc-cell${today}" role="gridcell"><span class="gc-muted">Not joined yet</span></div>`;
          if (!isYou && member.sharesSchedule === false) {
            return `<div class="gc-cell${today}" role="gridcell"><span class="gc-muted gc-private">${svgIcon("lock")} Private</span></div>`;
          }
          // Never "Free" while the calendar is not connected.
          if (isNotConnected(member)) return `<div class="gc-cell${today}" role="gridcell"><span class="gc-muted">Unknown</span></div>`;
          const events = memberDayEvents(member, day.date);
          if (!events) return `<div class="gc-cell${today}" role="gridcell"><span class="gc-muted">No times yet</span></div>`;
          if (!events.length) return `<div class="gc-cell${today}" role="gridcell"><span class="gc-free">Free</span></div>`;
          const items = events
            .map((event) => {
              const title = event.title || "Busy";
              return `<div class="gc-event${event.title ? "" : " is-busy"}${event.hidden ? " is-private" : ""}"><span class="gc-time">${escapeHtml(eventTimeLabel(event, day))}</span>` +
                `<strong>${event.hidden ? svgIcon("lock") : ""}${escapeHtml(title)}</strong>${event.location ? `<small>${escapeHtml(event.location)}</small>` : ""}</div>`;
            })
            .join("");
          return `<div class="gc-cell${today}" role="gridcell">${items}</div>`;
        })
        .join("");
      return person + cells;
    })
    .join("");

  grid.style.setProperty("--gc-days", week.length);
  grid.innerHTML = `<div class="gc-corner" role="columnheader"></div>${dayHeads}${rows}`;
}

$("groupCalPrevWeek").addEventListener("click", () => {
  ui.groupCalOffset -= 1;
  renderGroupCalendar();
});
$("groupCalNextWeek").addEventListener("click", () => {
  ui.groupCalOffset += 1;
  renderGroupCalendar();
});
$("groupCalThisWeek").addEventListener("click", () => {
  ui.groupCalOffset = 0;
  renderGroupCalendar();
});

$("myAgenda").addEventListener("click", async (event) => {
  if (event.target.closest("[data-open-calendars]")) {
    if (session.guest) return openSignInUpsell();
    openDialog(dialogs.calendar);
    return;
  }
  const privateButton = event.target.closest("[data-private-title]");
  if (privateButton) {
    const title = privateButton.dataset.privateTitle;
    const wasHidden = isHidden(hiddenKeys, title);
    saveSharing(await toggleHidden(sharing, title));
    await refreshHiddenKeys();
    renderMyCalendar();
    schedulePublish();
    await republishToGroup();
    showToast(wasHidden ? `"${title}" is visible again, as your sharing settings allow.` : `"${title}" is private: nobody sees it, not even as busy.`);
    return;
  }
  const button = event.target.closest("[data-pick-title]");
  if (!button) return;
  const title = button.dataset.pickTitle;
  const wasPicked = isPicked(sharing, title);
  saveSharing(togglePicked(sharing, title));
  renderMyCalendar();
  schedulePublish();
  if (session.state.privacy === "details" && sharing.groups === "some") await republishToGroup();
  showToast(wasPicked ? `"${title}" will show as Busy.` : `"${title}" can be seen by anyone set to "Only events I pick".`);
});

function levelOptions(levels, selected, { defaultLabel } = {}) {
  const options = defaultLabel ? [`<option value=""${selected ? "" : " selected"}>${escapeHtml(defaultLabel)}</option>`] : [];
  for (const level of levels) {
    options.push(`<option value="${level}"${level === selected ? " selected" : ""}>${escapeHtml(LEVEL_LABELS[level])}</option>`);
  }
  return options.join("");
}

function renderSharingDialog() {
  $("shareFriendsDefault").innerHTML = levelOptions(LEVELS, sharing.friends);
  $("shareGroups").innerHTML = levelOptions(GROUP_LEVELS, sharing.groups);
  $("shareGroupsHint").textContent =
    session.state.privacy === "details"
      ? "This group allows event names, so this choice applies here."
      : "This group is set to busy/free only, so it sees no names whatever you pick. Anyone in the group can change that under Privacy.";

  const list = acceptedFriends();
  $("shareSignedOut").hidden = Boolean(ui.user);
  $("shareFriendList").innerHTML = !ui.user
    ? ""
    : list.length
      ? list
          .map(
            ({ party }) => `<div class="share-friend"><label class="share-friend-row"><span>${escapeHtml(party.name)}</span>
              <select class="text-input" data-share-friend="${escapeAttribute(party.id)}">${levelOptions(LEVELS, sharing.perFriend[party.id] || "", {
                defaultLabel: `Default (${LEVEL_LABELS[sharing.friends]})`,
              })}</select></label>
              <div class="share-grant" data-grant-slot="${escapeAttribute(party.id)}">${grantSlotMarkup(party)}</div></div>`
          )
          .join("")
      : '<p class="form-hint">No friends yet. Add them under Manage people → Friends.</p>';

  $("sharePickedList").innerHTML = sharing.picked.length
    ? sharing.picked
        .map((key) => `<button type="button" class="share-picked-chip" data-unpick="${escapeAttribute(key)}">${escapeHtml(key)} <span aria-hidden="true">×</span></button>`)
        .join("")
    : '<p class="form-hint">None yet. Tap an event in Your calendar to pick it.</p>';

  const privateNames = [...new Set(allMyEvents().filter((event) => isHidden(hiddenKeys, event.title)).map((event) => event.title))];
  const elsewhere = Math.max(0, sharing.hidden.length - hiddenKeys.size);
  $("sharePrivateList").innerHTML =
    privateNames
      .map((title) => `<button type="button" class="share-picked-chip is-private" data-unhide="${escapeAttribute(title)}">${svgIcon("lock")} ${escapeHtml(title)} <span aria-hidden="true">×</span></button>`)
      .join("") +
    (elsewhere ? `<p class="form-hint">${elsewhere} more not in the calendars on this device.</p>` : "") ||
    '<p class="form-hint">None. Tap the lock on an event in Your calendar to make it private.</p>';
  $("shareSyncNote").textContent = ui.user
    ? "These choices follow you to any device you sign in on."
    : "Sign in and these choices follow you to your other devices.";
}

const whenLabel = (date) => `${formatDayStamp(date)}, ${formatClock(date)}`;

/** A friend's "for a while" control: the running share, or the form to start one. */
function grantSlotMarkup(party) {
  const grant = activeGrant(sharing, party.id);
  if (grant) {
    return `<p class="grant-on">${svgIcon("clock")} <span><strong>${escapeHtml(LEVEL_LABELS[grant.level])}</strong> until ${escapeHtml(whenLabel(new Date(grant.until)))}</span>
      <button type="button" class="text-button" data-stop-grant="${escapeAttribute(party.id)}">Stop</button></p>`;
  }
  const levels = ["all", "some", "busy"].map((level) => `<option value="${level}">${escapeHtml(LEVEL_LABELS[level])}</option>`).join("");
  const lengths = GRANT_LENGTHS.map((entry) => `<option value="${entry.key}">${escapeHtml(entry.label)}</option>`).join("");
  return `<details><summary>Share more for a while</summary><div class="grant-form">
    <select class="text-input" data-grant-level aria-label="What ${escapeAttribute(party.name)} sees">${levels}</select>
    <select class="text-input" data-grant-length aria-label="For how long">${lengths}</select>
    <button type="button" class="outline-button" data-start-grant="${escapeAttribute(party.id)}">Start</button></div></details>`;
}

$("shareFriendList").addEventListener("click", (event) => {
  const start = event.target.closest("[data-start-grant]");
  const stop = event.target.closest("[data-stop-grant]");
  if (!start && !stop) return;
  const id = (start || stop).dataset.startGrant || (start || stop).dataset.stopGrant;
  const party = acceptedFriends().find((entry) => entry.party.id === id)?.party;
  if (!party) return;
  if (start) {
    const form = start.closest(".grant-form");
    const level = form.querySelector("[data-grant-level]").value;
    const until = grantEnd(form.querySelector("[data-grant-length]").value);
    saveSharing(setGrant(sharing, id, level, until));
    showToast(`${party.name} sees ${LEVEL_LABELS[level].toLowerCase()} until ${whenLabel(until)}, then it goes back.`);
  } else {
    saveSharing(clearGrant(sharing, id));
    showToast(`Back to your usual setting for ${party.name}.`);
  }
  // Only this friend's slot, so unsaved changes elsewhere in the dialog stay put.
  document.querySelector(`[data-grant-slot="${CSS.escape(id)}"]`).innerHTML = grantSlotMarkup(party);
  renderMyCalendar();
  schedulePublish();
});

$("sharePrivateList").addEventListener("click", async (event) => {
  const chip = event.target.closest("[data-unhide]");
  if (!chip) return;
  saveSharing(await toggleHidden(sharing, chip.dataset.unhide));
  await refreshHiddenKeys();
  renderSharingDialog();
  renderMyCalendar();
  schedulePublish();
  await republishToGroup();
});

$("sharingButton").addEventListener("click", () => {
  renderSharingDialog();
  openDialog(dialogs.sharing);
});

$("sharePickedList").addEventListener("click", (event) => {
  const chip = event.target.closest("[data-unpick]");
  if (!chip) return;
  saveSharing({ ...sharing, picked: sharing.picked.filter((key) => key !== chip.dataset.unpick) });
  renderSharingDialog();
});

$("saveSharing").addEventListener("click", async () => {
  const perFriend = {};
  for (const select of document.querySelectorAll("[data-share-friend]")) {
    if (select.value) perFriend[select.dataset.shareFriend] = select.value;
  }
  // Keep choices for friends who are not in the list right now (not loaded yet).
  const shown = new Set([...document.querySelectorAll("[data-share-friend]")].map((select) => select.dataset.shareFriend));
  for (const [id, level] of Object.entries(sharing.perFriend)) if (!shown.has(id)) perFriend[id] = level;

  saveSharing({ ...sharing, friends: $("shareFriendsDefault").value, groups: $("shareGroups").value, perFriend });
  dialogs.sharing.close();
  renderMyCalendar();
  schedulePublish();
  if (session.state.privacy === "details") await republishToGroup();
  showToast("Sharing saved.");
});

/* Always busy: the same hours blocked every week */

/** Puts your always-busy hours (times only, never labels) on your row in this group. */
async function syncBlockedToGroup() {
  const mine = me();
  // A guest can only send their own painted hours (lib/guests.js), so their
  // always-busy rules stay on their device.
  if (!mine || session.needsSignIn || session.guest) return;
  const wanted = rulesForGroup(sharing.blocked);
  if (JSON.stringify(wanted) === JSON.stringify(mine.blocked || [])) return;
  await mutate((draft) => {
    const member = draft.members.find((entry) => entry.id === memberId);
    if (!member) return;
    if (wanted.length) member.blocked = wanted;
    else delete member.blocked;
    member.updatedAt = new Date().toISOString();
  });
}

let blockedDays = [1, 2, 3, 4, 5];

function renderBlocked() {
  const rules = sharing.blocked || [];
  $("blockedPresets").innerHTML = BLOCK_PRESETS.map((preset) => {
    const added = rules.some((rule) => rule.id === addRule([], preset)[0].id);
    return `<button type="button" class="preset-chip${added ? " added" : ""}" data-blocked-preset="${preset.key}"${added ? " disabled" : ""}>
      <strong>${escapeHtml(preset.label)}</strong><small>${escapeHtml(describeRule(preset))}</small></button>`;
  }).join("");
  $("blockedDays").innerHTML = DAY_NAMES.map((name, index) => ({ name, day: index }))
    // Monday first, like the rest of the week pickers.
    .sort((a, b) => ((a.day + 6) % 7) - ((b.day + 6) % 7))
    .map(({ name, day }) => `<label class="weekday-chip"><input type="checkbox" value="${day}"${blockedDays.includes(day) ? " checked" : ""} /><span>${name}</span></label>`)
    .join("");
  $("blockedList").innerHTML = rules.length
    ? rules
        .map(
          (rule) => `<div class="blocked-row"><span class="blocked-icon">${svgIcon("lock")}</span><div><strong>${escapeHtml(rule.label || "Busy")}</strong><small>${escapeHtml(describeRule(rule))}</small></div>
          <button type="button" class="text-button" data-remove-blocked="${escapeAttribute(rule.id)}" aria-label="Stop blocking ${escapeAttribute(rule.label || describeRule(rule))}">Remove</button></div>`
        )
        .join("")
    : '<p class="form-hint">Nothing yet. Tap a quick add above, or choose days and times.</p>';
  $("blockedSyncNote").textContent = ui.user
    ? "Saved to your account, so it follows you to your other devices and every group you're in."
    : "Saved on this device, for every group you open here. Sign in to use it on your other devices too.";
}

async function saveBlocked(rules, message) {
  const before = (sharing.blocked || []).length;
  saveSharing({ ...sharing, blocked: rules });
  renderBlocked();
  showToast(message || (sharing.blocked.length > before ? "Blocked every week." : "Removed."));
  schedulePublish();
  await syncBlockedToGroup();
  render();
}

function openBlocked() {
  for (const dialog of [dialogs.settings]) if (dialog.open) dialog.close();
  renderBlocked();
  openDialog(dialogs.blocked);
}

for (const id of ["blockedButton", "mineBlockedButton", "settingsBlockedButton"]) $(id).addEventListener("click", openBlocked);

$("blockedPresets").addEventListener("click", (event) => {
  const chip = event.target.closest("[data-blocked-preset]");
  const preset = chip && BLOCK_PRESETS.find((entry) => entry.key === chip.dataset.blockedPreset);
  if (!preset) return;
  saveBlocked(addRule(sharing.blocked, preset), `${preset.label}: ${describeRule(preset)}, blocked every week.`);
});

$("blockedDays").addEventListener("change", () => {
  blockedDays = [...$("blockedDays").querySelectorAll("input:checked")].map((input) => Number(input.value));
});

$("blockedForm").addEventListener("submit", (event) => {
  event.preventDefault();
  if (!blockedDays.length) {
    showToast("Pick at least one day.");
    return;
  }
  const rule = { days: blockedDays, start: $("blockedStart").value, end: $("blockedEnd").value, label: $("blockedLabel").value };
  const [clean] = addRule([], rule);
  if (!clean) {
    showToast("Choose a start and an end time that aren't the same.");
    return;
  }
  if ((sharing.blocked || []).some((entry) => entry.id === clean.id)) {
    showToast("Those times are already blocked.");
    return;
  }
  $("blockedLabel").value = "";
  saveBlocked(addRule(sharing.blocked, rule), `${describeRule(clean)}, blocked every week.`);
});

$("blockedList").addEventListener("click", (event) => {
  const button = event.target.closest("[data-remove-blocked]");
  if (!button) return;
  saveBlocked(removeRule(sharing.blocked, button.dataset.removeBlocked), "Removed. Those hours are free again.");
});

/* A friend's calendar, as much as they chose to show you */

function renderFriendCalendar() {
  const view = ui.friendCalendar;
  if (!view) return;
  const base = startOfWeek(addDays(new Date(), view.offset * 7), settings().weekStartsOn);
  const week = buildWeek(base, { today: new Date() });
  $("friendCalendarTitle").textContent = `${view.name}'s calendar`;
  $("friendWeekLabel").textContent = formatWeekLabel(week[0].date, week.length);
  const body = $("friendAgenda");
  renderFreeTogether(view, week);
  if (view.loading) {
    body.innerHTML = '<p class="form-hint">Loading…</p>';
    return;
  }
  if (!view.events) {
    body.innerHTML = `<div class="agenda-blank"><strong>${escapeHtml(view.name)} isn't sharing their calendar with you.</strong><p>You'll still see when they're busy in groups you share.</p></div>`;
    return;
  }
  $("friendCalendarUpdated").textContent = [
    view.sharedUntil ? `Shared with you until ${whenLabel(new Date(view.sharedUntil))}` : "",
    view.updatedAt ? `Updated ${formatRelative(view.updatedAt)}` : "",
  ].filter(Boolean).join(" · ");
  body.innerHTML = `<div class="agenda compact-agenda">${agendaMarkup(week, view.events, { owner: false, emptyText: "Free" })}</div>`;
}

/** Your own busy time between two dates: calendars, always-busy hours and what you marked in this group. */
function myBusyRanges(from, to) {
  const ranges = allMyEvents().filter((event) => !event.allDay).map((event) => ({ start: event.start, end: event.end }));
  ranges.push(...blockedEvents(sharing.blocked, from, to));
  const mine = me();
  if (mine) {
    // Known busy hours still block while the calendar is not connected (the check is ignored here).
    for (let day = new Date(from); day < to; day = addDays(day, 1)) ranges.push(...(busyBlocksFor({ ...mine, calendarCheck: undefined }, day) || []));
  }
  return ranges;
}

/** "Free together": hours this week when neither of you is busy, from what they share with you. */
function renderFreeTogether(view, week) {
  const box = $("freeTogether");
  const first = view.name.split(" ")[0];
  if (view.loading) {
    box.replaceChildren();
    return;
  }
  if (!view.events) {
    box.innerHTML = `<p class="form-hint">${escapeHtml(first)} isn't sharing their calendar with you, so Waddle can't tell when you're both free. You can still start a 1-on-1 and pick a time together.</p>`;
    return;
  }
  const from = week[0].date;
  const to = addDays(week[week.length - 1].date, 1);
  const theirs = view.events.filter((event) => !event.allDay && new Date(event.end) > from && new Date(event.start) < to);
  const limited = hoursLimitBusy(hoursLimitFor(friendLimitKey(view.id)), from, to);
  const windows = freeTogether(week, [...theirs, ...myBusyRanges(from, to), ...limited], { dayStart: settings().dayStart, dayEnd: settings().dayEnd, minHours: 1 }).slice(0, 8);
  const chips = windows
    .map(
      (window) => `<button type="button" class="together-chip" data-together="${window.start.getTime()}-${window.end.getTime()}">
        <strong>${escapeHtml(formatDayStamp(window.start))}</strong><span>${escapeHtml(formatClock(window.start))} – ${escapeHtml(formatClock(window.end))}</span></button>`
    )
    .join("");
  box.innerHTML = `<p class="field-label">You're both free</p>${
    windows.length
      ? `<div class="together-list">${chips}</div><p class="form-hint">Tap a time to plan it with ${escapeHtml(first)}.${
          theirs.length ? "" : ` Nothing is on ${escapeHtml(first)}'s shared calendar this week, so these may just be your free times.`
        }</p>`
      : `<p class="form-hint">No free time in common left this week. Try next week.</p>`
  }${hoursLimitControl(friendLimitKey(view.id))}`;
}

$("freeTogether").addEventListener("click", (event) => {
  const chip = event.target.closest("[data-together]");
  const view = ui.friendCalendar;
  if (!chip || !view) return;
  const [start, end] = chip.dataset.together.split("-").map(Number);
  // A 1-on-1 plan starts as two hours at most; the time can still be changed.
  startOneOnOne(view.id, { start: new Date(start), end: new Date(Math.min(end, start + 2 * 3600 * 1000)) });
});

$("friendPlanButton").addEventListener("click", () => {
  if (ui.friendCalendar) startOneOnOne(ui.friendCalendar.id);
});

/**
 * Opens the 1-on-1 space with one friend, making it the first time. `when`
 * ({ start, end }) opens the plan form at that time. Both friends reach the
 * same space (see pairSlug), so it is never made twice.
 */
async function startOneOnOne(friendId, when = null) {
  if (!friends.loaded) await loadFriends();
  const entry = acceptedFriends().find(({ party }) => party.id === friendId);
  if (!entry) {
    showToast("You can plan a 1-on-1 once you're friends.");
    return;
  }
  const { row, party } = entry;
  const slug = await pairSlug(row.id);
  const setup = {
    name: `${displayName().split(" ")[0]} & ${party.name.split(" ")[0]}`.slice(0, 60),
    friend: { id: party.id, name: party.name, email: party.email || "" },
    window: when ? { start: when.start.toISOString(), end: when.end.toISOString() } : null,
  };
  if (slug === session.slug) {
    for (const dialog of [dialogs.friends, dialogs.friendCalendar, dialogs.friendProfile]) if (dialog.open) dialog.close();
    await setUpPair(setup);
    if (!when) showToast(`This is your 1-on-1 with ${party.name.split(" ")[0]}.`);
    return;
  }
  rememberSetup(slug, setup);
  window.location.href = groupUrl(slug);
}

/** First visit to a 1-on-1: name it, lock it to the two of you, and add your friend. */
async function setUpPair({ name, friend, window: when }) {
  if (!friend?.id || !isPairSlug(session.slug)) return;
  const fresh = groupKind() !== "pair";
  const party = { id: friend.id, name: String(friend.name || "Your friend").slice(0, 60), email: friend.email || "" };
  const present = findMemberForParty(session.state.members, party);
  if (fresh || !present || present.userId !== party.id) {
    await mutate(
      (draft) => {
        if (draft.kind !== "pair") {
          draft.kind = "pair";
          if (name) draft.name = name;
          // Only the two of you can change it.
          if (ui.user) {
            draft.settings.locked = true;
            draft.ownerId = draft.ownerId || ui.user.id;
            const mine = draft.members.find((entry) => entry.id === memberId);
            if (mine) mine.userId = ui.user.id;
          }
        }
        const already = findMemberForParty(draft.members, party);
        if (already) {
          linkMemberToParty(already, party);
          return;
        }
        draft.members.push({
          id: createId("member"),
          name: party.name,
          initials: initialsFor(party.name),
          palette: AVATAR_PALETTES[draft.members.length % AVATAR_PALETTES.length],
          userId: party.id,
          ...(party.email ? { email: normalizeEmail(party.email) } : {}),
          pending: true,
          weekly: [],
          busy: [],
          updatedAt: new Date().toISOString(),
        });
      },
      { note: fresh ? `1-on-1 started: ${name || session.state.name}` : `${party.name} joined the 1-on-1` }
    );
  }
  if (when?.start && when?.end) {
    ui.pendingWindow = { start: new Date(when.start), end: new Date(when.end) };
    openPlanDialog();
  }
}

async function openFriendCalendar(friendId, name) {
  ui.friendCalendar = { id: friendId, name, offset: 0, loading: true, events: null, updatedAt: null };
  $("friendCalendarUpdated").textContent = "";
  renderFriendCalendar();
  openDialog(dialogs.friendCalendar);
  const { data, error } = await shareStore.sharedWithMe(friendId);
  if (ui.friendCalendar?.id !== friendId) return;
  ui.friendCalendar.loading = false;
  ui.friendCalendar.events = error || !data ? null : cleanSharedEvents(data.events);
  ui.friendCalendar.updatedAt = data?.updated_at || null;
  ui.friendCalendar.sharedUntil = data?.shared_until || null;
  if (error) showToast("Couldn't load their calendar. Try again in a moment.");
  renderFriendCalendar();
}

$("friendPrevWeek").addEventListener("click", () => {
  if (!ui.friendCalendar) return;
  ui.friendCalendar.offset -= 1;
  renderFriendCalendar();
});
$("friendNextWeek").addEventListener("click", () => {
  if (!ui.friendCalendar) return;
  ui.friendCalendar.offset += 1;
  renderFriendCalendar();
});

/* Navigation chrome */

/** Opens or closes the phone menu drawer, with its dimmed backdrop. */
function setMenuOpen(open) {
  $("sidebar").classList.toggle("open", open);
  $("menuBackdrop").hidden = !open;
  $("mobileMenu").setAttribute("aria-expanded", String(open));
}

$("mobileMenu").addEventListener("click", () => setMenuOpen(!$("sidebar").classList.contains("open")));
$("menuBackdrop").addEventListener("click", () => setMenuOpen(false));
document.addEventListener("keydown", (event) => {
  // An open dialog handles its own Escape; the drawer waits for the next one.
  if (event.key !== "Escape" || document.querySelector("dialog[open]") || !$("sidebar").classList.contains("open")) return;
  setMenuOpen(false);
  $("mobileMenu").focus();
});

for (const item of document.querySelectorAll(".nav-item")) {
  item.addEventListener("click", () => {
    setMenuOpen(false);
    if (!item.getAttribute("href")) return;
    for (const link of document.querySelectorAll(".main-nav .nav-item")) link.classList.remove("active");
    item.classList.add("active");
  });
}

/* Free now: your status, and friends at a glance */

/** One friend's line under their name, or null when there's nothing to say. */
function statusLine(friendId) {
  const status = friendStatus({ presence: glance.presence.get(friendId), events: glance.shares.get(friendId) });
  if (!status) return null;
  if (status.kind === "free-now") {
    return { kind: status.kind, text: `Free now until ${formatClock(status.until)}${status.note ? ` · ${status.note}` : ""}` };
  }
  if (status.kind === "busy") return { kind: status.kind, text: `Busy until ${formatClock(status.until)}` };
  return { kind: status.kind, text: status.until ? `No plans until ${formatClock(status.until)}` : "No more plans today" };
}

async function loadGlance() {
  if (!ui.user || !presenceStore || !shareStore) {
    glance.presence.clear();
    glance.shares.clear();
    renderFreeNow();
    return;
  }
  const [presence, shares] = await Promise.all([presenceStore.listActive(), shareStore.sharedWithMeAll()]);
  if (!presence.error) glance.presence = new Map(presence.data.map((row) => [row.user_id, row]));
  if (!shares.error) glance.shares = new Map(shares.data.map((row) => [row.owner_id, cleanSharedEvents(row.events)]));
  renderFriends();
  renderFreeNow();
}

/** The strip on the main page: friends who said they're free right now. */
function renderFreeNow() {
  const strip = $("freeNowStrip");
  const now = new Date();
  const free = acceptedFriends()
    .map(({ party }) => ({ party, presence: glance.presence.get(party.id) }))
    .filter(({ presence }) => presence && new Date(presence.until) > now);
  strip.hidden = !free.length;
  if (!free.length) {
    strip.replaceChildren();
    return;
  }
  strip.innerHTML = `<span class="free-now-label"><span class="status-dot" aria-hidden="true"></span>Free now</span>${free
    .map(({ party, presence }) => {
      const photo = safeImageUrl(party.photo);
      return `<button type="button" class="free-chip" data-view-calendar="${escapeAttribute(party.id)}" data-friend-name="${escapeAttribute(party.name)}">
        <span class="avatar avatar-lilac"${photo ? ` style="background-image:url(&quot;${escapeAttribute(photo)}&quot;);background-size:cover;background-position:center"` : ""}>${photo ? "" : escapeHtml(initialsFor(party.name))}</span>
        <span><strong>${escapeHtml(party.name)}</strong><small>until ${escapeHtml(formatClock(new Date(presence.until)))}${presence.note ? ` · ${escapeHtml(presence.note)}` : ""}</small></span></button>`;
    })
    .join("")}`;
}

$("freeNowStrip").addEventListener("click", (event) => {
  const chip = event.target.closest("[data-view-calendar]");
  if (!chip || !shareStore || !ui.user) return;
  openFriendCalendar(chip.dataset.viewCalendar, chip.dataset.friendName || "Your friend");
});

/** Your own status, at the top of the Friends tab. */
function renderStatusCard() {
  const mine = ui.user ? glance.presence.get(ui.user.id) : null;
  const on = Boolean(mine && new Date(mine.until) > new Date());
  $("statusCard").classList.toggle("on", on);
  $("statusTitle").textContent = on ? `You're free until ${formatClock(new Date(mine.until))}` : "Free right now?";
  $("statusDetail").textContent = on ? (mine.note ? `“${mine.note}” · friends can see this` : "Your friends can see this.") : "Let your friends know at a glance.";
  $("statusActions").innerHTML = on
    ? '<button type="button" class="outline-button" id="freeStop">Stop</button>'
    : `<select class="text-input" id="freeLength" aria-label="For how long">${FREE_LENGTHS.map((entry) => `<option value="${entry.key}">${escapeHtml(entry.label)}</option>`).join("")}</select>
       <input class="text-input" id="freeNote" maxlength="80" placeholder="Up for coffee? (optional)" aria-label="Note for friends" />
       <button type="button" class="primary-button" id="freeStart">I'm free</button>`;
}

$("statusActions").addEventListener("click", async (event) => {
  if (!presenceStore || !ui.user) return;
  const start = event.target.closest("#freeStart");
  const stop = event.target.closest("#freeStop");
  if (!start && !stop) return;
  (start || stop).disabled = true;
  const { error } = start
    ? await presenceStore.set(ui.user.id, freeUntil($("freeLength").value), $("freeNote").value)
    : await presenceStore.clear(ui.user.id);
  if (error) {
    (start || stop).disabled = false;
    showToast("Couldn't update your status. Try again in a moment.");
    return;
  }
  await loadGlance();
  showToast(start ? "Friends can see you're free." : "Status cleared.");
});

setInterval(() => {
  if (document.visibilityState === "visible") loadGlance();
}, 5 * 60 * 1000);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") loadGlance();
});

/* ------------------------------------------------------------- startup */

let previousUserId = null;

async function start() {
  renderSources();
  renderGoogleState();
  render();

  if (supabaseClient) {
    const { data } = await supabaseClient.auth.getSession();
    previousUserId = data.session?.user?.id || null;
    captureProviderToken(data.session);
    renderAccount(data.session?.user);
    supabaseClient.auth.onAuthStateChange(async (_event, authSession) => {
      const changed = (authSession?.user?.id || null) !== previousUserId;
      previousUserId = authSession?.user?.id || null;
      captureProviderToken(authSession);
      renderAccount(authSession?.user);
      renderGoogleState();
      if (!changed) return;
      // A new sign-in may mean an invite addressed to this person is waiting.
      friends.loaded = false;
      if (authSession?.user) {
        await loadRemoteProfile(authSession.user);
        // Coming through the sign-in gate, or signing in as a guest: load the group now (that joins it too).
        if (session.needsSignIn || session.guest) {
          await loadWorkspace();
          if (!session.needsSignIn) recordVisit();
        } else await ensureMembership();
        await loadFriends({ force: true });
        await acceptPendingInvite();
        await loadRemoteSharing();
        loadRemoteUpkeep();
        loadGlance();
        loadGoogleServer();
        loadRemoteGroups().then(renderUpkeepToday);
      } else {
        renderFriends();
        loadGlance();
        loadGoogleServer();
        if (session.slug !== DEMO_SLUG) await loadWorkspace();
      }
    });
    if (data.session?.user) await loadRemoteProfile(data.session.user);
  } else {
    renderAccount(null);
  }

  await loadWorkspace();
  await applyPendingName();
  await syncBlockedToGroup();
  // Behind the sign-in gate nothing about the group is known, not even its name.
  if (!session.needsSignIn) recordVisit();
  await loadFriends();
  await acceptPendingInvite();
  await refreshHiddenKeys();
  renderMyCalendar();
  await loadRemoteSharing();
  loadRemoteUpkeep();
  loadGlance();
  await loadGoogleServer();
  autoSyncCalendars();

  // Coming back from the Google consent screen: pull busy times straight away.
  if (new URLSearchParams(window.location.search).has("calendar")) {
    const { data } = supabaseClient ? await supabaseClient.auth.getSession() : { data: null };
    captureProviderToken(data?.session);
    if (googleToken()) await syncGoogle();
    else showToast("Google didn't grant calendar access. Try Connect again, or add your calendar's secret iCal address instead.");
    renderGoogleState();
    // Drop the marker so a reload doesn't re-run this.
    const url = new URL(window.location.href);
    url.searchParams.delete("calendar");
    window.history.replaceState(null, "", url);
  }
}

/**
 * Google's calendar access token (handed over once, on the OAuth callback;
 * never written to the shared workspace). It lasts about an hour and can't be renewed
 * without a server-side client secret. It stays in this tab's session storage
 * until expiry; the server holds the separate refresh token when configured.
 */
let volatileGoogleToken = null;
function googleToken() {
  try {
    window.localStorage.removeItem(STORAGE.googleToken); // clear older persistent copies
    const saved = JSON.parse(window.sessionStorage.getItem(STORAGE.googleToken) || "null");
    if (saved?.token && saved.expires > Date.now()) return saved.token;
  } catch {
    /* Old plain-string value or blocked storage: treat as not connected. */
  }
  return volatileGoogleToken?.expires > Date.now() ? volatileGoogleToken.token : null;
}

function setGoogleToken(token) {
  volatileGoogleToken = { token, expires: Date.now() + 55 * 60 * 1000 };
  try {
    window.localStorage.removeItem(STORAGE.googleToken);
    window.sessionStorage.setItem(STORAGE.googleToken, JSON.stringify(volatileGoogleToken));
  } catch {
    /* Storage blocked: syncing still works on this page. */
  }
}

function clearGoogleToken() {
  volatileGoogleToken = null;
  try {
    window.localStorage.removeItem(STORAGE.googleToken);
    window.sessionStorage.removeItem(STORAGE.googleToken); // where older versions kept it
  } catch {
    /* Nothing stored. */
  }
}

/** Calls api/google.js as the signed-in person. Returns the fetch Response. */
async function googleApi(method, query = null, body = null) {
  const token = await accessToken();
  return fetch(`/api/google${query ? `?${new URLSearchParams(query)}` : ""}`, {
    method,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { "Content-Type": "application/json" } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
}

/** Whether this server can keep Google syncing on its own, and whether it has your consent stored. */
async function loadGoogleServer() {
  if (!ui.user) {
    googleServer.configured = false;
    googleServer.connected = false;
    googleServer.known = false;
    renderGoogleState();
    return;
  }
  try {
    const response = await googleApi("GET");
    if (!response.ok) throw new Error(`google-${response.status}`);
    const payload = await response.json();
    googleServer.configured = payload.configured === true;
    googleServer.connected = payload.connected === true;
    googleServer.known = true;
    // Connected on another device: list it here too, so it can be removed and its sync time kept.
    if (googleServer.connected) ensureGoogleSource();
  } catch {
    googleServer.known = false;
    /* Offline or no server: keep the browser-only flow. */
  }
  renderGoogleState();
}

function ensureGoogleSource() {
  if (calendarSources.some((source) => source.type === "google")) return;
  calendarSources.push({ type: "google", label: "Google Calendar", url: "google" });
  saveSources();
}

/** Only the "Connect Google Calendar" round trip carries calendar access; a plain sign-in's token can't read calendars. */
function captureProviderToken(authSession) {
  if (authSession?.provider_token && new URLSearchParams(window.location.search).has("calendar")) {
    setGoogleToken(authSession.provider_token);
    // The refresh token comes only this once: hand it to the server so syncing outlives the hour.
    if (authSession.provider_refresh_token && authSession.provider_refresh_token !== googleServer.handedOver) {
      googleServer.handedOver = authSession.provider_refresh_token;
      googleApi("POST", null, { refreshToken: authSession.provider_refresh_token })
        .then((response) => response.json())
        .then((payload) => {
          googleServer.configured = payload.configured === true;
          googleServer.connected = payload.connected === true;
          googleServer.known = true;
          renderGoogleState();
        })
        .catch(() => {});
    }
    ensureGoogleSource();
  }
}

async function loadRemoteProfile(user) {
  const { data, error } = await supabaseClient
    .from("profiles")
    .select("display_name, photo_url, share_schedule")
    .eq("id", user.id)
    .maybeSingle();
  if (error) return;
  if (!data) {
    // First sign-in on a project without the profile trigger: create the row
    // so friend requests can show a name instead of an email address.
    await supabaseClient.from("profiles").upsert({
      id: user.id,
      display_name: displayName(),
      photo_url: profile.photo || null,
      share_schedule: profile.shareSchedule,
      updated_at: new Date().toISOString(),
    });
    return;
  }
  profile = {
    ...profile,
    name: data.display_name || profile.name,
    photo: data.photo_url || profile.photo,
    shareSchedule: data.share_schedule !== false,
  };
  writeJson(STORAGE.profile, profile);
  renderChrome();
}

start();

/* Home screen app */

let installPrompt = null;

function renderInstallCard() {
  const mode = installMode({ standalone: isStandalone(), canPrompt: Boolean(installPrompt), userAgent: navigator.userAgent, maxTouchPoints: navigator.maxTouchPoints });
  $("installCard").hidden = mode === "none";
  $("installButton").hidden = mode !== "prompt";
  $("installSteps").innerHTML = mode === "ios"
    ? `In Safari, tap Share ${svgIcon("share")} then <strong>Add to Home Screen</strong>.`
    : "Opens like an app, full screen, no App Store.";
}

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  installPrompt = event;
  renderInstallCard();
});
window.addEventListener("appinstalled", () => {
  installPrompt = null;
  renderInstallCard();
  showToast("Waddle is on your home screen.");
});
$("installButton").addEventListener("click", async () => {
  if (!installPrompt) return;
  const prompt = installPrompt;
  installPrompt = null;
  await prompt.prompt();
  renderInstallCard();
});
renderInstallCard();
registerServiceWorker();
