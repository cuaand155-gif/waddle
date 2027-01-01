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
export function singleFlight(handler, keyOf = (...args) => JSON.stringify(args)) {
  const pending = new Map();
  return (...args) => {
    const key = keyOf(...args);
    if (pending.has(key)) {
      args[0]?.preventDefault?.();
      return pending.get(key);
    }
    const promise = Promise.resolve(handler(...args)).finally(() => pending.delete(key));
    pending.set(key, promise);
    return promise;
  };
}
