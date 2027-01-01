// Waddle's service worker: lets the home screen app open without a connection.
//
// Navigations and our own JS/CSS go network-first, so a deploy shows up on the
// next load and the cache is only a fallback for when you are offline. The API,
// Supabase and anything else cross-origin are never cached: they pass straight
// through to the network.

// Bump the version whenever SHELL changes; activate deletes the old cache.
const CACHE = "waddle-v30";

// The app shell: the page, every module app.js imports (directly or not), styles and icons.
const SHELL = [
  "/",
  "/app.js",
  "/press.js",
  "/booking-owner.js",
  "/styles.css",
  "/build/react/islands.js",
  "/build/react/islands.css",
  "/lib/activities.js",
  "/lib/appearance.js",
  "/lib/avatar.js",
  "/lib/blocked.js",
  "/lib/hours-limit.js",
  "/lib/booking.js",
  "/lib/calendar-export.js",
  "/lib/checklist.js",
  "/lib/events.js",
  "/lib/friends.js",
  "/lib/hangout.js",
  "/lib/hangout-history.js",
  "/lib/groups.js",
  "/lib/guests.js",
  "/lib/membership.js",
  "/lib/notifications.js",
  "/lib/palettes.js",
  "/lib/phone.js",
  "/lib/places.js",
  "/lib/food.js",
  "/lib/winner-accept.js",
  "/lib/winner-handoff.js",
  "/lib/watch-night.js",
  "/lib/watch-night-plan.js",
  "/lib/someday-plan.js",
  "/lib/single-flight.js",
  "/lib/constellations-import.js",
  "/lib/split.js",
  "/lib/planner.js",
  "/lib/presence.js",
  "/lib/push.js",
  "/lib/pwa.js",
  "/lib/sharing.js",
  "/lib/styles.js",
  "/lib/store.js",
  "/lib/sync.js",
  "/lib/calendar-health.js",
  "/lib/together.js",
  "/lib/someday.js",
  "/lib/flags.js",
  "/lib/upkeep.js",
  "/lib/invites.js",
  "/lib/quorum.js",
  "/manifest.webmanifest",
  "/icons/favicon.svg",
  "/icons/icon-32.png",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-512.png",
  "/icons/apple-touch-icon.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(SHELL.map((path) => new Request(path, { cache: "reload" }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith("waddle-") && key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  // Not ours to cache: the API and every other origin (Supabase, fonts, the CDN).
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;

  if (request.mode === "navigate") {
    // Every planner URL is the same page (the group lives in the query string), and
    // every /book/<handle> is book.html, so one cache entry covers each.
    const key = /^\/book(\/|$)/.test(url.pathname) ? "/book" : "/";
    event.respondWith(networkFirst(event, key));
  } else if (/\.(js|css)$/.test(url.pathname)) {
    event.respondWith(networkFirst(event, url.pathname));
  } else {
    event.respondWith(caches.match(request, { ignoreSearch: true }).then((hit) => hit || fetch(request)));
  }
});

async function networkFirst(event, key) {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(event.request);
    if (response.ok && response.type === "basic") event.waitUntil(cache.put(key, response.clone()));
    return response;
  } catch (error) {
    const cached = await cache.match(key);
    if (cached) return cached;
    throw error;
  }
}

// Push notifications (sent by api/_push.js to people who turned them on).
// The message says what happened and which page to open; nothing else.
self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : "" };
  }
  event.waitUntil(
    self.registration.showNotification(data.title || "Waddle", {
      body: data.body || "",
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      tag: data.tag || undefined,
      // Up to two buttons (Going, Can't make it) when the push carries a one-tap link (api/notify.js).
      actions: Array.isArray(data.actions) ? data.actions.slice(0, 2) : undefined,
      data: {
        url: typeof data.url === "string" && data.url.startsWith("/") ? data.url : "/",
        rsvpToken: typeof data.rsvpToken === "string" ? data.rsvpToken : undefined,
      },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  // A button answers in place: no sign-in is needed, the one-time link is the credential.
  if (data.rsvpToken && (event.action === "going" || event.action === "cant")) {
    event.waitUntil(answerFromNotification(data.rsvpToken, event.action === "going" ? "yes" : "no"));
    return;
  }
  const url = new URL(data.url || "/", self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      const open = windows.find((client) => client.url === url);
      return open ? open.focus() : self.clients.openWindow(url);
    })
  );
});

// Saves a one-tap answer and says what happened, in a second quiet notification.
async function answerFromNotification(token, answer) {
  let saved = false;
  try {
    const response = await fetch("/api/notify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "rsvp", token, answer }),
    });
    saved = response.ok;
  } catch {
    saved = false;
  }
  const title = saved ? (answer === "yes" ? "You're going" : "Got it") : "Couldn't save that";
  const body = saved ? "Waddle has your answer." : "Open Waddle to answer.";
  return self.registration.showNotification(title, { body, icon: "/icons/icon-192.png", badge: "/icons/icon-192.png", tag: "rsvp-result" });
}
