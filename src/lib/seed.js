/**
 * The schedule, hardcoded. Everything here is editable at /plan — this module
 * only supplies the factory default and the reset target.
 *
 * `startMin` is minutes since 05:30. See src/lib/time.js for why.
 */

import { parseClock } from './time.js';

/** @type {import('../models/types.js').WeekdayCode[]} */
export const ALL_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** @type {import('../models/types.js').WeekdayCode[]} */
export const CLASS_DAYS = ['Tue', 'Wed', 'Fri', 'Sat'];

/** @type {import('../models/types.js').WeekdayCode[]} */
export const NON_CLASS_DAYS = ['Mon', 'Thu', 'Sun'];

/**
 * @param {import('../models/types.js').WeekdayCode} weekday
 * @returns {boolean}
 */
export function isClassDay(weekday) {
  return CLASS_DAYS.includes(weekday);
}

/**
 * @param {Object} spec
 * @returns {import('../models/types.js').BlockTemplate}
 */
function tpl(spec) {
  const startMin = parseClock(spec.from);
  const endMin = parseClock(spec.to);
  // from === to means the block wraps the whole day rather than lasting zero.
  const span = (endMin - startMin + 1440) % 1440 || 1440;
  const durationMin = spec.durationMin ?? span;
  return {
    id: spec.id,
    title: spec.title,
    category: spec.category,
    layer: spec.layer || 'foreground',
    startMin,
    durationMin,
    days: spec.days,
    quotaKey: spec.quotaKey,
    locked: Boolean(spec.locked),
  };
}

/** @returns {import('../models/types.js').BlockTemplate[]} */
export function seedTemplates() {
  return [
    tpl({
      id: 'fajr',
      title: 'Fajr namaz',
      from: '05:30',
      to: '05:45',
      category: 'faith',
      days: ALL_DAYS,
      quotaKey: 'namaz',
    }),
    tpl({
      id: 'house-clean',
      title: 'House clean + leave for gym',
      from: '05:45',
      to: '06:00',
      category: 'home',
      days: ALL_DAYS,
    }),
    tpl({
      id: 'gym',
      title: 'Gym',
      from: '06:00',
      to: '08:30',
      category: 'body',
      days: ALL_DAYS,
      quotaKey: 'gym',
    }),
    tpl({
      id: 'commute-home',
      title: 'Commute home',
      from: '08:30',
      to: '09:00',
      category: 'transit',
      days: ALL_DAYS,
    }),
    tpl({
      id: 'freshup-breakfast',
      title: 'Fresh up + breakfast',
      from: '09:00',
      to: '09:30',
      category: 'home',
      days: ALL_DAYS,
    }),
    tpl({
      id: 'saif-class',
      title: "Saif's class (teaching)",
      from: '09:30',
      to: '10:30',
      category: 'teaching',
      days: CLASS_DAYS,
      quotaKey: 'teaching',
      locked: true,
    }),
    tpl({
      id: 'recovery-sleep-long',
      title: 'Recovery sleep',
      from: '09:30',
      to: '12:30',
      category: 'sleep',
      days: NON_CLASS_DAYS,
      quotaKey: 'sleep',
    }),
    tpl({
      id: 'recovery-sleep-short',
      title: 'Recovery sleep',
      from: '10:30',
      to: '12:30',
      category: 'sleep',
      days: CLASS_DAYS,
      quotaKey: 'sleep',
    }),
    tpl({
      id: 'freshup-lunch',
      title: 'Fresh up + light lunch',
      from: '12:30',
      to: '13:30',
      category: 'home',
      days: ALL_DAYS,
    }),
    tpl({
      id: 'applications',
      title: 'Job applications',
      from: '13:30',
      to: '14:30',
      category: 'career',
      days: ALL_DAYS,
      quotaKey: 'applications',
    }),
    tpl({
      id: 'prep-1',
      title: 'Interview prep — block 1',
      from: '14:30',
      to: '15:30',
      category: 'career',
      days: ALL_DAYS,
      quotaKey: 'interviewPrep',
    }),
    tpl({
      id: 'em-standup',
      title: 'Event Management standup',
      from: '15:30',
      to: '16:00',
      category: 'meeting',
      days: ALL_DAYS,
      locked: true,
    }),
    tpl({
      id: 'jh-standup',
      title: 'JH internal standup',
      from: '16:00',
      to: '16:30',
      category: 'meeting',
      days: ALL_DAYS,
      locked: true,
    }),
    tpl({
      id: 'leetcode',
      title: 'LeetCode',
      from: '16:30',
      to: '17:30',
      category: 'career',
      days: ALL_DAYS,
      quotaKey: 'leetcode',
    }),
    tpl({
      id: 'ciam-huddle',
      title: 'CIAM daily huddle',
      from: '17:30',
      to: '18:00',
      category: 'meeting',
      days: ALL_DAYS,
      locked: true,
    }),
    tpl({
      id: 'bhaijan-1',
      title: "Bhaijan's work",
      from: '18:00',
      to: '20:30',
      category: 'bhaijan',
      days: ALL_DAYS,
      quotaKey: 'bhaijan',
    }),
    tpl({
      id: 'dinner',
      title: 'Dinner',
      from: '20:30',
      to: '21:30',
      category: 'home',
      days: ALL_DAYS,
    }),
    tpl({
      id: 'bhaijan-2',
      title: "Bhaijan's work (cont.)",
      from: '21:30',
      to: '22:00',
      category: 'bhaijan',
      days: ALL_DAYS,
      quotaKey: 'bhaijan',
    }),
    tpl({
      id: 'collab-1',
      title: 'Collab Stack (personal project)',
      from: '22:00',
      to: '23:30',
      category: 'project',
      days: ALL_DAYS,
      quotaKey: 'project',
    }),
    tpl({
      id: 'sana-class',
      title: "Sana's class (teaching)",
      from: '23:30',
      to: '00:30',
      category: 'teaching',
      days: CLASS_DAYS,
      quotaKey: 'teaching',
      locked: true,
    }),
    tpl({
      id: 'prep-2',
      title: 'Interview prep — block 2',
      from: '23:30',
      to: '00:30',
      category: 'career',
      days: NON_CLASS_DAYS,
      quotaKey: 'interviewPrep',
    }),
    tpl({
      id: 'collab-2',
      title: 'Collab Stack (cont.)',
      from: '00:30',
      to: '01:00',
      category: 'project',
      days: ALL_DAYS,
      quotaKey: 'project',
    }),
    tpl({
      id: 'office-catchup',
      title: 'Office work (catch-up)',
      from: '01:00',
      to: '02:00',
      category: 'office',
      days: ALL_DAYS,
      quotaKey: 'office',
    }),
    tpl({
      id: 'core-sleep',
      title: 'Core sleep',
      from: '02:00',
      to: '05:30',
      category: 'sleep',
      days: ALL_DAYS,
      quotaKey: 'sleep',
    }),
    // Layer 2. Overlaps everything from 18:00 to 02:00 and accrues on its own.
    tpl({
      id: 'office-window',
      title: 'Office work',
      from: '18:00',
      to: '02:00',
      category: 'office',
      layer: 'background',
      days: ALL_DAYS,
      quotaKey: 'office',
    }),
  ];
}

/** @returns {Object.<string, import('../models/types.js').QuotaDef>} */
export function seedQuotas() {
  return {
    sleep: { targetHours: 6.0, type: 'weeklyAverage' },
    gym: { targetHours: 2.5, type: 'daily' },
    leetcode: { targetHours: 1.0, type: 'daily' },
    interviewPrep: {
      targetHours: 2.0,
      type: 'daily',
      note: 'only 1h fits on class days',
    },
    bhaijan: { targetHours: 3.0, type: 'daily' },
    project: { targetHours: 2.0, type: 'daily' },
    office: { targetHours: 4.0, type: 'daily', layer: 'background' },
    teaching: { targetHours: 2.0, type: 'daily', days: CLASS_DAYS },
    applications: { targetHours: 1.0, type: 'daily' },
    namaz: { targetCount: 5, type: 'daily' },
  };
}

export const QUOTA_LABELS = {
  sleep: 'Sleep',
  gym: 'Gym',
  leetcode: 'LeetCode',
  interviewPrep: 'Interview prep',
  bhaijan: "Bhaijan's work",
  project: 'Collab Stack',
  office: 'Office work',
  teaching: 'Teaching',
  applications: 'Applications',
  namaz: 'Namaz',
};

/** Fixed alarms that are not tied to a block. `at` is 'HH:mm' wall clock. */
export const FIXED_ALARMS = [
  { id: 'wind-down', at: '01:45', title: 'Wind down', body: 'Fifteen minutes to hard stop.' },
  { id: 'hard-stop', at: '01:55', title: 'Hard stop', body: 'Phone down. Core sleep at 02:00.' },
  { id: 'pre-wake', at: '05:25', title: 'Pre-wake', body: 'Five minutes to Fajr.' },
  { id: 'fajr-alarm', at: '05:30', title: 'Fajr', body: 'Fajr namaz now.' },
  { id: 'leave-gym', at: '05:55', title: 'Leave for gym', body: 'Out the door in five minutes.' },
];

/** Used when the Aladhan API is unreachable. Mumbai, rough annual midpoints. */
export const FALLBACK_PRAYER_TIMES = {
  Fajr: '05:15',
  Dhuhr: '12:45',
  Asr: '16:20',
  Maghrib: '18:55',
  Isha: '20:10',
};
