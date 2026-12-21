// The bridge between app.js and the React screens (src/, built into
// build/react/islands.js). app.js publishes a snapshot of what's on screen
// after every render and provides named actions; a React screen subscribes to
// the snapshot and calls the actions. Both load this one module from
// /lib/store.js, so they share it.
//
// While Waddle moves to React one screen at a time, this keeps a single source
// of truth: the group lives in app.js's session, and saves still go through
// its mutate().

const listeners = new Set();
const actions = new Map();
let snapshot = null;

/** Replaces the snapshot (a new object each time) and tells every subscriber. */
export function publish(next) {
  snapshot = next;
  for (const listener of listeners) listener();
}

export function getSnapshot() {
  return snapshot;
}

/** For React's useSyncExternalStore: returns the unsubscribe function. */
export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** app.js registers what a screen may ask it to do. */
export function provide(name, handler) {
  actions.set(name, handler);
}

/** A screen asks app.js to do something; nothing happens if it isn't provided. */
export function act(name, ...args) {
  return actions.get(name)?.(...args);
}
