/**
 * Prayer times from Aladhan, cached per logical day in IndexedDB via the
 * settings slice. Offline or malformed responses fall back to the hardcoded
 * approximations in seed.js — the app never blocks on this.
 *
 * Mumbai, method 1 (Karachi / University of Islamic Sciences).
 */

import { FALLBACK_PRAYER_TIMES } from './seed.js';
import { validatePrayerResponse } from '../models/validators.js';

const ENDPOINT = 'https://api.aladhan.com/v1/timingsByCity';
const CITY = 'Mumbai';
const COUNTRY = 'India';
const METHOD = 1;

/**
 * @param {string} logicalDate 'yyyy-MM-dd'
 * @returns {Promise<{timings: Object.<string,string>, source: 'network'|'fallback'}>}
 */
export async function fetchPrayerTimes(logicalDate) {
  const [year, month, day] = logicalDate.split('-');
  const url = `${ENDPOINT}/${day}-${month}-${year}?city=${encodeURIComponent(
    CITY
  )}&country=${encodeURIComponent(COUNTRY)}&method=${METHOD}`;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const response = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!response.ok) throw new Error(`Aladhan responded ${response.status}`);
    const json = await response.json();
    const timings = validatePrayerResponse(json);
    if (!timings) throw new Error('Aladhan response did not match the expected shape');
    return { timings, source: 'network' };
  } catch (err) {
    console.warn('[circadia] prayer times unavailable, using fallback:', err.message);
    return { timings: { ...FALLBACK_PRAYER_TIMES }, source: 'fallback' };
  }
}
