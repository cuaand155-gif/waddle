// Stops a double tap from doing one thing twice. While a call is still saving,
// the same call (same arguments, or the same key) returns the first call's
// promise instead of starting another save. Dependency-free, so the browser
// and the tests use the same rule.

/**
 * Wraps `handler`. A repeat call with the same key while the first one is
 * still running gets the first call's result and does nothing else. A form
 * submit that is skipped still has its default action cancelled, so the page
 * never reloads on a second press.
 */
export function singleFlight(handler, keyOf = (...args) => JSON.stringify(args), maxMs = 15000) {
  const pending = new Map();
  return (...args) => {
    const key = keyOf(...args);
    if (pending.has(key)) {
      args[0]?.preventDefault?.();
      return pending.get(key);
    }
    const promise = Promise.resolve(handler(...args));
    // Released when the call settles, fails, or has hung for maxMs, so a failed or
    // stuck save never blocks the next tap.
    const release = () => {
      clearTimeout(timer);
      if (pending.get(key) === promise) pending.delete(key);
    };
    const timer = setTimeout(release, maxMs);
    promise.then(release, release);
    pending.set(key, promise);
    return promise;
  };
}
