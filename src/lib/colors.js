/**
 * Colour helpers. The palette itself lives in index.css as custom properties;
 * this module only computes the things CSS cannot — chiefly the time-of-day
 * hue map that makes the Day Dial look like the day it represents.
 */

/**
 * @param {import('../models/types.js').Category} category
 * @returns {string} a CSS value usable anywhere
 */
export function categoryColor(category) {
  return `var(--cat-${category}, var(--slate))`;
}

/** @param {string} hex */
function toRgb(hex) {
  const value = hex.replace('#', '');
  return [
    parseInt(value.slice(0, 2), 16),
    parseInt(value.slice(2, 4), 16),
    parseInt(value.slice(4, 6), 16),
  ];
}

/** @param {number[]} rgb */
function toHex(rgb) {
  return `#${rgb.map((c) => Math.round(Math.min(255, Math.max(0, c))).toString(16).padStart(2, '0')).join('')}`;
}

/**
 * @param {string} a hex
 * @param {string} b hex
 * @param {number} t 0..1
 * @returns {string} hex
 */
export function mixHex(a, b, t) {
  const from = toRgb(a);
  const to = toRgb(b);
  return toHex(from.map((c, i) => c + (to[i] - c) * t));
}

/**
 * The ring's hue map, keyed by minutes since 05:30. Travelling clockwise from
 * the top the eye should read: dawn amber, daylight bone, dusk, violet
 * evening, deep night, pre-dawn violet, back to dawn.
 *
 * @type {Array<[number, string]>}
 */
const HUE_STOPS = [
  [0, '#E2A33C'], // 05:30 dawn
  [150, '#E5C083'], // 08:00 morning
  [210, '#E8E3D6'], // 09:00 daylight
  [690, '#E8E3D6'], // 17:00 daylight
  [750, '#D08C4A'], // 18:00 dusk
  [930, '#7A5A93'], // 21:00 evening violet
  [1110, '#4A3A7A'], // 00:00 night violet
  [1230, '#1B2038'], // 02:00 deep night
  [1350, '#2E2652'], // 04:00 pre-dawn
  [1440, '#E2A33C'], // 05:30 dawn again
];

/**
 * @param {number} minFromDayStart 0..1440
 * @returns {string} hex
 */
export function hueForMinute(minFromDayStart) {
  const m = ((minFromDayStart % 1440) + 1440) % 1440;
  for (let i = 0; i < HUE_STOPS.length - 1; i += 1) {
    const [fromMin, fromHex] = HUE_STOPS[i];
    const [toMin, toHexValue] = HUE_STOPS[i + 1];
    if (m >= fromMin && m <= toMin) {
      const span = toMin - fromMin || 1;
      return mixHex(fromHex, toHexValue, (m - fromMin) / span);
    }
  }
  return HUE_STOPS[0][1];
}

/**
 * @param {string} hex
 * @param {number} alpha
 * @returns {string} rgba()
 */
export function withAlpha(hex, alpha) {
  const [r, g, b] = toRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
