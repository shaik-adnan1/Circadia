/**
 * The one place that knows what "today" means.
 *
 * THE DATE RULE
 * -------------
 * A logical day runs 05:30 → 05:30. Everything between midnight and 05:30
 * belongs to the *previous* calendar date. That covers the spec's two
 * statements at once: the active day runs 05:30 → 02:00 next morning, and the
 * 00:00–02:00 tail (plus the 02:00–05:30 core sleep that follows it) is booked
 * against the day it belongs to, not the calendar date on the wall.
 *
 * Consequence you want: core sleep sits at the BOTTOM of the timeline
 * (startMin 1230) and its hours count toward the day you just finished, which
 * is the only way a sleep-debt ledger reads correctly.
 *
 * Nothing outside this module may do raw Date arithmetic across midnight.
 */

import { addDays, addMinutes, differenceInMinutes, format, parseISO } from 'date-fns';
import { fromZonedTime, toZonedTime } from 'date-fns-tz';

export const TZ = 'Asia/Kolkata';

/** Minutes past midnight at which a logical day begins. 05:30. */
export const DAY_START_MIN = 330;

export const MINUTES_PER_DAY = 1440;

const WEEKDAY_CODES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/**
 * Wall-clock view of an instant in Asia/Kolkata. The returned Date's local
 * getters read as Kolkata time — never send it back over an API boundary.
 * @param {Date|number|string=} instant
 * @returns {Date}
 */
export function zoned(instant = Date.now()) {
  return toZonedTime(toDate(instant), TZ);
}

/**
 * @param {Date|number|string} value
 * @returns {Date}
 */
export function toDate(value) {
  if (value instanceof Date) return value;
  if (typeof value === 'number') return new Date(value);
  return parseISO(value);
}

/**
 * The logical date an instant belongs to.
 * @param {Date|number|string=} instant
 * @returns {string} 'yyyy-MM-dd'
 */
export function getLogicalDay(instant = Date.now()) {
  const z = zoned(instant);
  const minutesIntoCalendarDay = z.getHours() * 60 + z.getMinutes();
  const anchor = minutesIntoCalendarDay < DAY_START_MIN ? addDays(z, -1) : z;
  return format(anchor, 'yyyy-MM-dd');
}

/**
 * The real instant at which a logical day begins (05:30 IST).
 * @param {string} logicalDate 'yyyy-MM-dd'
 * @returns {Date}
 */
export function logicalDayStart(logicalDate) {
  return fromZonedTime(`${logicalDate}T05:30:00`, TZ);
}

/**
 * @param {string} logicalDate
 * @param {number} minFromStart minutes since 05:30
 * @returns {Date}
 */
export function minuteToInstant(logicalDate, minFromStart) {
  return addMinutes(logicalDayStart(logicalDate), minFromStart);
}

/**
 * How far into the logical day an instant sits. Can be negative or > 1440 if
 * the instant is outside the day — callers decide what that means.
 * @param {string} logicalDate
 * @param {Date|number|string} instant
 * @returns {number} minutes since 05:30
 */
export function instantToMinute(logicalDate, instant) {
  return differenceInMinutes(toDate(instant), logicalDayStart(logicalDate));
}

/**
 * Minutes-since-05:30 for a wall clock time on the same logical day.
 * @param {number} hour
 * @param {number} minute
 * @returns {number}
 */
export function clockToMin(hour, minute) {
  return (hour * 60 + minute - DAY_START_MIN + MINUTES_PER_DAY) % MINUTES_PER_DAY;
}

/**
 * @param {string} hhmm '18:00'
 * @returns {number} minutes since 05:30
 */
export function parseClock(hhmm) {
  const [h, m] = String(hhmm).split(':').map(Number);
  return clockToMin(h || 0, m || 0);
}

/**
 * Render minutes-since-05:30 back to a 24h wall clock label.
 * @param {number} minFromStart
 * @returns {string} 'HH:mm'
 */
export function clockLabel(minFromStart) {
  const abs = (Math.round(minFromStart) + DAY_START_MIN) % MINUTES_PER_DAY;
  const norm = (abs + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  const h = Math.floor(norm / 60);
  const m = norm % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * @param {Date|number|string} instant
 * @returns {string} 'HH:mm' in Kolkata
 */
export function timeLabel(instant) {
  return format(zoned(instant), 'HH:mm');
}

/**
 * @param {string} logicalDate
 * @returns {import('../models/types.js').WeekdayCode}
 */
export function weekdayOf(logicalDate) {
  const d = logicalDayStart(logicalDate);
  return /** @type {import('../models/types.js').WeekdayCode} */ (
    WEEKDAY_CODES[zoned(d).getDay()]
  );
}

/**
 * @param {string} logicalDate
 * @returns {string} 'Mon 4 Aug'
 */
export function dateLabel(logicalDate) {
  return format(logicalDayStart(logicalDate), 'EEE d MMM');
}

/**
 * @param {string} logicalDate
 * @param {number} delta
 * @returns {string}
 */
export function shiftLogicalDate(logicalDate, delta) {
  return format(addDays(zoned(logicalDayStart(logicalDate)), delta), 'yyyy-MM-dd');
}

/**
 * A descending list of logical dates ending at `endDate`.
 * @param {string} endDate
 * @param {number} count
 * @returns {string[]} oldest first
 */
export function lastNDates(endDate, count) {
  const out = [];
  for (let i = count - 1; i >= 0; i -= 1) out.push(shiftLogicalDate(endDate, -i));
  return out;
}

/**
 * '2h 30m', '45m', '0m'. Never negative — use fmtSigned for balances.
 * @param {number} minutes
 * @returns {string}
 */
export function fmtDuration(minutes) {
  const total = Math.max(0, Math.round(minutes));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

/**
 * Signed balance with a real minus sign: '−2h 45m', '+40m', '0m'.
 * @param {number} minutes
 * @returns {string}
 */
export function fmtSigned(minutes) {
  const rounded = Math.round(minutes);
  if (rounded === 0) return '0m';
  const sign = rounded < 0 ? '−' : '+';
  return `${sign}${fmtDuration(Math.abs(rounded))}`;
}

/**
 * Countdown in tabular figures. Always the same character count for a given
 * magnitude so the clock does not shift width while running.
 * @param {number} ms
 * @returns {string} 'H:MM:SS' or 'MM:SS'
 */
export function fmtCountdown(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/**
 * @param {Date|number|string} instant
 * @returns {string} ISO string
 */
export function iso(instant) {
  return toDate(instant).toISOString();
}
