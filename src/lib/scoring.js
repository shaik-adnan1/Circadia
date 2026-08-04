/**
 * Everything the app scores. Pure functions, shared by the memoised selectors
 * and by the end-of-day roll-up so a live day and an archived day are computed
 * by exactly the same code.
 */

import { adherencePct, endMin, foreground, sleepMinutes } from './schedule.js';
import { QUOTA_LABELS } from './seed.js';
import { fmtDuration, weekdayOf } from './time.js';
import { PRAYERS } from '../models/types.js';

/** The daily sleep target used by the debt ledger, in minutes. */
export const SLEEP_TARGET_MIN = 360;

/** Below this the ledger goes red. */
export const SLEEP_DEBT_ALARM_MIN = -180;

/**
 * Minutes logged against each quota for one day.
 *
 * @param {import('../models/types.js').BlockInstance[]} blocks
 * @param {number} backgroundLoggedMin
 * @param {number} nowMin
 * @returns {Object.<string, number>}
 */
export function loggedByQuota(blocks, backgroundLoggedMin, nowMin) {
  /** @type {Object.<string, number>} */
  const out = {};
  for (const block of foreground(blocks)) {
    if (!block.quotaKey) continue;
    if (block.category === 'sleep') continue; // handled separately, see sleepMinutes
    out[block.quotaKey] = (out[block.quotaKey] || 0) + block.loggedMin;
  }
  out.sleep = sleepMinutes(blocks, nowMin);
  out.office = (out.office || 0) + backgroundLoggedMin;
  return out;
}

/**
 * How many minutes of a quota are still reachable today.
 *
 * A block you are currently inside counts for everything it has left to give,
 * not just the part after this instant. Otherwise every quota breaches sixty
 * seconds after its block starts, purely because you have not pressed Start
 * yet, and the Breach tier becomes noise you learn to ignore. A block only
 * stops counting once it is actually over.
 *
 * @param {import('../models/types.js').BlockInstance[]} blocks
 * @param {string} quotaKey
 * @param {number} nowMin
 * @returns {number}
 */
export function remainingCapacity(blocks, quotaKey, nowMin) {
  let total = 0;
  for (const block of blocks) {
    if (block.quotaKey !== quotaKey) continue;
    if (block.status === 'done' || block.status === 'skipped') continue;
    if (endMin(block) <= nowMin) continue; // over; whatever was missed is gone
    total += Math.max(0, block.durationMin - block.loggedMin);
  }
  return total;
}

/**
 * How much of the daily sleep target the day has got round to offering yet.
 *
 * Sleep blocks are clustered — mid-day recovery and the 02:00 core block — so
 * measuring a day in progress against the whole 6h reads as a six-hour deficit
 * at breakfast. The target is pro-rated by how much of the day's scheduled
 * sleep has actually elapsed.
 *
 * @param {import('../models/types.js').BlockInstance[]} blocks
 * @param {number} nowMin
 * @param {number} targetMin
 * @returns {number}
 */
export function sleepTargetSoFar(blocks, nowMin, targetMin = SLEEP_TARGET_MIN) {
  const sleepBlocks = blocks.filter(
    (b) => b.category === 'sleep' && b.layer === 'foreground'
  );
  const total = sleepBlocks.reduce((sum, b) => sum + b.durationMin, 0);
  if (total === 0) return targetMin;
  const passed = sleepBlocks.reduce(
    (sum, b) => sum + Math.max(0, Math.min(b.durationMin, nowMin - b.startMin)),
    0
  );
  return (targetMin * passed) / total;
}

/**
 * @param {import('../models/types.js').BlockInstance[]} blocks
 * @param {string} quotaKey
 * @returns {number} minutes the schedule actually offers today
 */
export function plannedCapacity(blocks, quotaKey) {
  return blocks
    .filter((b) => b.quotaKey === quotaKey)
    .reduce((sum, b) => sum + b.durationMin, 0);
}

/**
 * @param {Object} args
 * @param {import('../models/types.js').BlockInstance[]} args.blocks
 * @param {Object.<string, import('../models/types.js').QuotaDef>} args.quotas
 * @param {string} args.logicalDate
 * @param {number} args.backgroundLoggedMin
 * @param {Object.<string, boolean>} args.namaz
 * @param {number} args.nowMin
 * @returns {Array<{key: string, label: string, targetMin: number, loggedMin: number,
 *   plannedMin: number, remainingMin: number, pct: number, isCount: boolean,
 *   count: number, targetCount: number, applies: boolean, def: Object}>}
 */
export function quotaRows({ blocks, quotas, logicalDate, backgroundLoggedMin, namaz, nowMin }) {
  const weekday = weekdayOf(logicalDate);
  const logged = loggedByQuota(blocks, backgroundLoggedMin, nowMin);
  const namazCount = PRAYERS.filter((p) => namaz && namaz[p]).length;

  return Object.entries(quotas).map(([key, def]) => {
    const applies = !def.days || def.days.includes(weekday);
    const isCount = typeof def.targetCount === 'number';
    const targetMin = applies ? Math.round((def.targetHours || 0) * 60) : 0;
    const loggedMin = logged[key] || 0;
    const plannedMin = plannedCapacity(blocks, key);
    const remainingMin = remainingCapacity(blocks, key, nowMin);
    const targetCount = applies ? def.targetCount || 0 : 0;
    const pct = isCount
      ? targetCount === 0
        ? 100
        : Math.min(100, Math.round((namazCount / targetCount) * 100))
      : targetMin === 0
        ? 100
        : Math.min(100, Math.round((loggedMin / targetMin) * 100));

    return {
      key,
      label: QUOTA_LABELS[key] || key,
      targetMin,
      loggedMin,
      plannedMin,
      remainingMin,
      pct,
      isCount,
      count: namazCount,
      targetCount,
      applies,
      def,
    };
  });
}

/** Rounding slack, so a one-minute arithmetic wobble is not an alarm. */
const BREACH_TOLERANCE_MIN = 5;

/**
 * A breach is a quota that can no longer be met with the time left in the day.
 *
 * Three exemptions, all deliberate:
 *  - weekly-average quotas (sleep), where missing today is the design;
 *  - counts (namaz), because a prayer window closing is not arithmetic to nag
 *    about mid-day;
 *  - quotas the schedule never offered enough time for in the first place.
 *    Class-day interview prep can only ever reach 1h of a 2h target, and that
 *    is a plan problem with its own permanent chip and Rebalance action. Firing
 *    a red alarm about it every morning would train you to ignore red alarms.
 *
 * @param {ReturnType<typeof quotaRows>} rows
 * @returns {Array<{key: string, label: string, deficitMin: number, message: string}>}
 */
export function breaches(rows) {
  return rows
    .filter((row) => row.applies && !row.isCount && row.def.type !== 'weeklyAverage')
    .filter((row) => row.plannedMin >= row.targetMin)
    .map((row) => {
      const reachable = row.loggedMin + row.remainingMin;
      const deficitMin = Math.round(row.targetMin - reachable);
      return { row, deficitMin };
    })
    .filter(({ deficitMin }) => deficitMin > BREACH_TOLERANCE_MIN)
    .map(({ row, deficitMin }) => ({
      key: row.key,
      label: row.label,
      deficitMin,
      message: `${row.label} will fall ${fmtDuration(deficitMin)} short. ${fmtDuration(
        row.remainingMin
      )} of ${row.label.toLowerCase()} time is left today.`,
    }))
    .sort((a, b) => b.deficitMin - a.deficitMin);
}

/**
 * The known structural conflict: 2h of interview prep is asked for, but class
 * days only hold 1h because the 23:30 slot is Sana's class. This is surfaced
 * permanently rather than being discovered as a breach at 23:30.
 *
 * @param {ReturnType<typeof quotaRows>} rows
 * @returns {{shortfallMin: number, message: string}|null}
 */
export function classDayShortfall(rows) {
  const prep = rows.find((r) => r.key === 'interviewPrep');
  if (!prep || !prep.applies) return null;
  const shortfallMin = prep.targetMin - prep.plannedMin;
  if (shortfallMin <= 0) return null;
  return {
    shortfallMin,
    message: `Class-day shortfall: −${fmtDuration(shortfallMin)} interview prep`,
  };
}

/**
 * Freeze a day into the shape history stores.
 *
 * @param {Object} args
 * @returns {import('../models/types.js').DayLog}
 */
export function buildDayLog({
  logicalDate,
  blocks,
  quotas,
  todoIds,
  backgroundLoggedMin,
  namaz,
  nowMin = 1440,
}) {
  const rows = quotaRows({
    blocks,
    quotas,
    logicalDate,
    backgroundLoggedMin,
    namaz,
    nowMin,
  });
  /** @type {Object.<string, {targetMin: number, loggedMin: number}>} */
  const quotaSnapshot = {};
  for (const row of rows) {
    quotaSnapshot[row.key] = {
      targetMin: row.targetMin,
      loggedMin: row.isCount ? row.count : Math.round(row.loggedMin),
    };
  }

  // The background window's minutes only exist in `today` state while the day
  // is live. Stamp them onto its block so the archived day stands alone.
  const frozen = blocks.map((b) =>
    b.layer === 'background'
      ? { ...b, loggedMin: Math.round(backgroundLoggedMin), runningSince: null }
      : { ...b, loggedMin: Math.round(b.loggedMin), runningSince: null }
  );

  return {
    logicalDate,
    blocks: frozen,
    todoIds: todoIds || [],
    quotas: quotaSnapshot,
    sleepMin: Math.round(sleepMinutes(blocks, nowMin)),
    // What the sleep target amounts to at this point in the day. For a
    // finished day this is the full target; for a live one it is pro-rated.
    sleepTargetMin: Math.round(sleepTargetSoFar(blocks, nowMin)),
    adherencePct: adherencePct(blocks),
    namazCount: PRAYERS.filter((p) => namaz && namaz[p]).length,
  };
}

/**
 * Total foreground minutes logged in a day, plus the background window.
 * @param {import('../models/types.js').DayLog} log
 * @returns {number}
 */
export function loggedMinutesOf(log) {
  if (!log) return 0;
  return log.blocks.reduce((sum, b) => {
    if (b.category === 'sleep') return sum;
    return sum + (b.loggedMin || 0);
  }, 0);
}

/** Which quota keys feed which braid band. */
export const BRAID_BANDS = {
  career: ['leetcode', 'interviewPrep', 'applications'],
  work: ['office', 'bhaijan'],
  self: ['gym', 'project', 'teaching'],
};

/**
 * @param {import('../models/types.js').DayLog} log
 * @returns {{career: number, work: number, self: number}} minutes
 */
export function braidTotals(log) {
  const out = { career: 0, work: 0, self: 0 };
  if (!log) return out;
  for (const [band, keys] of Object.entries(BRAID_BANDS)) {
    out[band] = keys.reduce((sum, key) => sum + (log.quotas?.[key]?.loggedMin || 0), 0);
  }
  return out;
}

/**
 * Streaks break on `missed` only — a partial day still counts. Walks backwards
 * from the most recent day and stops at the first break.
 *
 * @param {import('../models/types.js').DayLog[]} logs oldest first
 * @param {(log: import('../models/types.js').DayLog) => 'hit'|'partial'|'miss'|'n/a'} judge
 * @returns {number}
 */
export function streakOf(logs, judge) {
  let streak = 0;
  for (let i = logs.length - 1; i >= 0; i -= 1) {
    const verdict = judge(logs[i]);
    if (verdict === 'n/a') continue;
    if (verdict === 'miss') break;
    streak += 1;
  }
  return streak;
}

const blockByTemplate = (log, templateId) =>
  log.blocks.find((b) => b.templateId === templateId) || null;

const quotaJudge = (key) => (log) => {
  const q = log.quotas?.[key];
  if (!q || q.targetMin === 0) return 'n/a';
  if (q.loggedMin <= 0) return 'miss';
  return q.loggedMin >= q.targetMin ? 'hit' : 'partial';
};

/**
 * @param {import('../models/types.js').DayLog[]} logs oldest first
 * @returns {Array<{key: string, label: string, days: number}>}
 */
export function streaks(logs) {
  return [
    { key: 'gym', label: 'Gym', days: streakOf(logs, quotaJudge('gym')) },
    {
      key: 'namaz',
      label: 'Namaz',
      days: streakOf(logs, (log) => {
        if (log.namazCount >= 5) return 'hit';
        return log.namazCount > 0 ? 'partial' : 'miss';
      }),
    },
    { key: 'leetcode', label: 'LeetCode', days: streakOf(logs, quotaJudge('leetcode')) },
    {
      key: 'sleepOnTime',
      label: 'Sleep on time',
      days: streakOf(logs, (log) => {
        const core = blockByTemplate(log, 'core-sleep');
        if (!core) return 'n/a';
        return core.status === 'missed' ? 'miss' : 'hit';
      }),
    },
    {
      key: 'hardStop',
      label: 'Hard stop 02:00',
      days: streakOf(logs, (log) => {
        const core = blockByTemplate(log, 'core-sleep');
        if (!core) return 'n/a';
        if (core.status === 'missed') return 'miss';
        if (!core.actualStart) return 'partial';
        const late = Date.parse(core.actualStart) - Date.parse(core.plannedStart);
        return late > 10 * 60_000 ? 'miss' : 'hit';
      }),
    },
  ];
}
