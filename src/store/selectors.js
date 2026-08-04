/**
 * Every derived number in the app. Nothing here is stored — recomputing is
 * cheap, stale duplicates are not.
 *
 * "Now" comes from `today.lastTickAt`, which the root clock advances every 15
 * seconds. Selectors must not read Date.now() or they would never memoise.
 */

import { createSelector } from '@reduxjs/toolkit';
import {
  adherencePct,
  backgroundAtMinute,
  blockAtMinute,
  endMin,
  foreground,
  nextBlockAfter,
} from '../lib/schedule.js';
import {
  SLEEP_DEBT_ALARM_MIN,
  SLEEP_TARGET_MIN,
  braidTotals,
  breaches,
  buildDayLog,
  classDayShortfall,
  loggedMinutesOf,
  quotaRows,
  streaks,
} from '../lib/scoring.js';
import { instantToMinute, lastNDates, weekdayOf } from '../lib/time.js';
import { WEEKDAYS } from '../models/types.js';

export const selectTemplates = (state) => state.schedule.templates;
export const selectQuotaDefs = (state) => state.schedule.quotas;
export const selectToday = (state) => state.today;
export const selectLogicalDate = (state) => state.today.logicalDate;
export const selectBlocks = (state) => state.today.blocks;
export const selectActiveBlockId = (state) => state.today.activeBlockId;
export const selectBackgroundWindow = (state) => state.today.backgroundWindow;
export const selectNamaz = (state) => state.today.namaz;
export const selectLastTickAt = (state) => state.today.lastTickAt;
export const selectTodosById = (state) => state.todos.byId;
export const selectTodoIds = (state) => state.todos.allIds;
export const selectHistoryByDate = (state) => state.history.byDate;
export const selectSettings = (state) => state.settings;
export const selectReminderSettings = (state) => state.settings.reminders;
export const selectPrayerTimes = (state) => state.settings.prayerTimes;
export const selectPomodoro = (state) => state.settings.pomodoro;

/** Minutes since 05:30, as of the last tick. */
export const selectNowMin = createSelector(
  [selectLogicalDate, selectLastTickAt],
  (logicalDate, lastTickAt) =>
    lastTickAt ? instantToMinute(logicalDate, lastTickAt) : 0
);

export const selectWeekday = createSelector([selectLogicalDate], (d) => weekdayOf(d));

export const selectBackgroundBlock = createSelector(
  [selectBlocks, selectNowMin],
  (blocks, nowMin) => backgroundAtMinute(blocks, nowMin)
);

/** The block the clock says you should be in, started or not. */
export const selectCurrentBlock = createSelector(
  [selectBlocks, selectNowMin],
  (blocks, nowMin) => blockAtMinute(blocks, nowMin)
);

/** The block you actually pressed start on. */
export const selectActiveBlock = createSelector(
  [selectBlocks, selectActiveBlockId],
  (blocks, activeId) => (activeId ? blocks.find((b) => b.id === activeId) || null : null)
);

export const selectNextBlock = createSelector([selectBlocks, selectNowMin], (blocks, nowMin) =>
  nextBlockAfter(blocks, nowMin)
);

export const selectQuotaRows = createSelector(
  [
    selectBlocks,
    selectQuotaDefs,
    selectLogicalDate,
    selectBackgroundWindow,
    selectNamaz,
    selectNowMin,
  ],
  (blocks, quotas, logicalDate, backgroundWindow, namaz, nowMin) =>
    quotaRows({
      blocks,
      quotas,
      logicalDate,
      backgroundLoggedMin: backgroundWindow.loggedMin,
      namaz,
      nowMin,
    })
);

export const selectBreaches = createSelector([selectQuotaRows], (rows) => breaches(rows));

export const selectClassDayShortfall = createSelector([selectQuotaRows], (rows) =>
  classDayShortfall(rows)
);

export const selectAdherence = createSelector([selectBlocks], (blocks) => adherencePct(blocks));

export const selectTodayLog = createSelector(
  [
    selectLogicalDate,
    selectBlocks,
    selectQuotaDefs,
    selectBackgroundWindow,
    selectNamaz,
    selectNowMin,
  ],
  (logicalDate, blocks, quotas, backgroundWindow, namaz, nowMin) =>
    buildDayLog({
      logicalDate,
      blocks,
      quotas,
      todoIds: [],
      backgroundLoggedMin: backgroundWindow.loggedMin,
      namaz,
      nowMin,
    })
);

/**
 * History with today spliced in, so every chart sees a continuous series that
 * ends at right now rather than yesterday.
 */
export const selectMergedHistory = createSelector(
  [selectHistoryByDate, selectTodayLog],
  (byDate, todayLog) => ({ ...byDate, [todayLog.logicalDate]: todayLog })
);

/**
 * @returns {Array<{date: string, log: import('../models/types.js').DayLog|null}>}
 */
const seriesFor = (byDate, endDate, count) =>
  lastNDates(endDate, count).map((date) => ({ date, log: byDate[date] || null }));

/**
 * The sleep target a given day is measured against. A day still in progress
 * carries a pro-rated target, so the ledger does not report six hours of debt
 * at breakfast. Days archived before this field existed fall back to the flat
 * target.
 * @param {import('../models/types.js').DayLog} log
 */
const targetOf = (log) =>
  typeof log.sleepTargetMin === 'number' ? log.sleepTargetMin : SLEEP_TARGET_MIN;

export const selectSleepSeries30 = createSelector(
  [selectMergedHistory, selectLogicalDate],
  (byDate, endDate) =>
    seriesFor(byDate, endDate, 30).map(({ date, log }) => ({
      date,
      sleepMin: log ? log.sleepMin : 0,
      deltaMin: log ? log.sleepMin - targetOf(log) : 0,
      hasData: Boolean(log),
    }))
);

/**
 * The ledger number: a 7-day rolling balance in minutes. Days with no record
 * are skipped rather than counted as zero sleep — the app should not invent
 * debt for days it was not running.
 */
export const selectSleepDebt = createSelector(
  [selectMergedHistory, selectLogicalDate],
  (byDate, endDate) => {
    const window = seriesFor(byDate, endDate, 7).filter(({ log }) => log);
    const balanceMin = window.reduce((sum, { log }) => sum + (log.sleepMin - targetOf(log)), 0);
    return {
      balanceMin,
      daysCounted: window.length,
      alarming: balanceMin < SLEEP_DEBT_ALARM_MIN,
      averageMin: window.length ? window.reduce((s, { log }) => s + log.sleepMin, 0) / window.length : 0,
    };
  }
);

/**
 * 52 weeks × 7 weekdays. Height encodes hours, saturation encodes completion.
 * Columns are padded at the front so every row is a single weekday — an
 * unaligned grid would put Tuesdays and Fridays in the same row and the field
 * would say nothing.
 */
export const selectConsistencyField = createSelector(
  [selectMergedHistory, selectLogicalDate],
  (byDate, endDate) => {
    const days = lastNDates(endDate, 364).map((date) => {
      const log = byDate[date];
      return {
        date,
        hours: log ? loggedMinutesOf(log) / 60 : 0,
        ratio: log ? log.adherencePct / 100 : 0,
        hasData: Boolean(log),
      };
    });

    const leadingPad = WEEKDAYS.indexOf(weekdayOf(days[0].date));
    const cells = [...Array(leadingPad).fill(null), ...days];
    while (cells.length % 7 !== 0) cells.push(null);

    /** @type {Array<Array<Object|null>>} */
    const columns = [];
    for (let i = 0; i < cells.length; i += 7) columns.push(cells.slice(i, i + 7));

    const maxHours = days.reduce((max, d) => Math.max(max, d.hours), 0) || 1;
    return { columns: columns.slice(-52), maxHours };
  }
);

export const selectLoadBraid = createSelector(
  [selectMergedHistory, selectLogicalDate],
  (byDate, endDate) =>
    seriesFor(byDate, endDate, 14).map(({ date, log }) => ({
      date,
      ...braidTotals(log),
      hasData: Boolean(log),
    }))
);

export const selectStreaks = createSelector(
  [selectMergedHistory, selectLogicalDate],
  (byDate, endDate) => {
    const logs = lastNDates(endDate, 180)
      .map((date) => byDate[date])
      .filter(Boolean);
    return streaks(logs);
  }
);

export const selectHeadlineStats = createSelector(
  [selectBlocks, selectTodayLog, selectStreaks, selectAdherence],
  (blocks, todayLog, streakList, adherence) => {
    const fg = foreground(blocks);
    const completed = fg.filter((b) => b.status === 'done').length;
    const longest = streakList.reduce(
      (best, s) => (s.days > best.days ? s : best),
      { label: 'none', days: 0 }
    );
    return {
      completed,
      total: fg.length,
      loggedMin: Math.round(loggedMinutesOf(todayLog)),
      longestStreak: longest,
      adherence,
    };
  }
);

/* ---------------------------------------------------------------- todos --- */

export const selectAllTodos = createSelector([selectTodosById, selectTodoIds], (byId, allIds) =>
  allIds.map((id) => byId[id]).filter(Boolean)
);

const PRIORITY_RANK = { must: 0, should: 1, could: 2 };

export const selectTodayTodos = createSelector(
  [selectAllTodos, selectLogicalDate],
  (todos, logicalDate) =>
    todos
      .filter((t) => t.createdOn <= logicalDate && (!t.done || t.createdOn === logicalDate))
      .sort((a, b) => {
        if (a.done !== b.done) return a.done ? 1 : -1;
        const rank = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
        if (rank !== 0) return rank;
        return b.rolledCount - a.rolledCount;
      })
);

export const selectRolledTodos = createSelector([selectTodayTodos], (todos) =>
  todos.filter((t) => t.rolledCount > 0 && !t.done)
);

export const selectUnfinishedMustIds = createSelector([selectTodayTodos], (todos) =>
  todos.filter((t) => !t.done && t.priority === 'must').map((t) => t.id)
);

/** todoId → blockId, from the block side, so the drawer can show placement. */
export const selectTodoPlacement = createSelector([selectBlocks], (blocks) => {
  /** @type {Object.<string, string>} */
  const out = {};
  for (const block of blocks) {
    for (const todoId of block.todoIds) out[todoId] = block.id;
  }
  return out;
});

/* ------------------------------------------------------------- reminders --- */

/** Today's prayer times, cached or fallback, as minutes-since-05:30. */
export const selectTodayPrayerTimes = createSelector(
  [selectPrayerTimes, selectLogicalDate],
  (prayerTimes, logicalDate) => prayerTimes.byDate[logicalDate] || null
);

export const selectDayProgress = createSelector([selectBlocks, selectNowMin], (blocks, nowMin) => {
  const fg = foreground(blocks);
  const done = fg.filter((b) => b.status === 'done' || b.status === 'skipped').length;
  const elapsed = Math.min(1440, Math.max(0, nowMin));
  return {
    done,
    total: fg.length,
    elapsedMin: elapsed,
    remainingMin: 1440 - elapsed,
    pastCount: fg.filter((b) => endMin(b) <= nowMin).length,
  };
});
