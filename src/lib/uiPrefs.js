/**
 * localStorage is for UI preferences only — things that are annoying but not
 * painful to lose. Never put data here.
 */

const KEY = 'circadia.ui';

function readAll() {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

/**
 * @param {string} key
 * @param {unknown} fallback
 */
export function readPref(key, fallback = null) {
  const value = readAll()[key];
  return value === undefined ? fallback : value;
}

/**
 * @param {string} key
 * @param {unknown} value
 */
export function writePref(key, value) {
  try {
    const all = readAll();
    all[key] = value;
    window.localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    // Private mode, quota, whatever. Preferences are not worth an error path.
  }
}
