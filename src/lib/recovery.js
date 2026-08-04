/**
 * Somewhere to put "your saved data was partly unreadable" without coupling
 * rehydration to React. Rehydration happens before the tree mounts, so the
 * warnings wait here until something is around to show them.
 */

/** @type {string[]} */
const pending = [];
/** @type {Set<Function>} */
const listeners = new Set();

/** @param {string} message */
export function reportRecovery(message) {
  if (!message || pending.includes(message)) return;
  pending.push(message);
  listeners.forEach((fn) => fn(pending.slice()));
}

/** @returns {string[]} */
export function drainRecovery() {
  const out = pending.slice();
  pending.length = 0;
  listeners.forEach((fn) => fn([]));
  return out;
}

/**
 * @param {(messages: string[]) => void} fn
 * @returns {() => void} unsubscribe
 */
export function onRecovery(fn) {
  listeners.add(fn);
  if (pending.length) fn(pending.slice());
  return () => listeners.delete(fn);
}
