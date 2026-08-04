/**
 * The few operations that need to read state, touch more than one slice, or
 * talk to the network.
 */

import { backgroundRemaining, fitTodos } from '../lib/autofit.js';
import { fetchPrayerTimes } from '../lib/prayer.js';
import { buildDay } from '../lib/schedule.js';
import { buildDayLog } from '../lib/scoring.js';
import { getLogicalDay } from '../lib/time.js';
import { rollDay, replaceHistory } from './historySlice.js';
import { replaceSchedule } from './scheduleSlice.js';
import { replaceSettings, setPrayerTimes } from './settingsSlice.js';
import { applyFit, initDay, reconcile } from './todaySlice.js';
import { replaceTodos, rollOver } from './todosSlice.js';
import {
  selectLogicalDate,
  selectNowMin,
  selectTodayTodos,
  selectUnfinishedMustIds,
} from './selectors.js';

/**
 * Called once after rehydration. Puts the store into a state that matches the
 * wall clock: rolls a finished day into history, builds the current day if it
 * is missing, and resumes any block that was running when the tab closed.
 *
 * @param {string} nowIso
 */
export const bootstrap = (nowIso) => (dispatch, getState) => {
  dispatch(reconcile(nowIso));
  dispatch(ensureCurrentDay(nowIso));
  dispatch(ensurePrayerTimes());
  const state = getState();
  return state.today.logicalDate;
};

/**
 * The 05:30 rollover. Safe to call on every tick — it does nothing unless the
 * logical day has actually turned over or the day was never built.
 *
 * @param {string} nowIso
 */
export const ensureCurrentDay = (nowIso) => (dispatch, getState) => {
  const state = getState();
  const target = getLogicalDay(nowIso);
  const current = state.today.logicalDate;
  const hasBlocks = state.today.blocks.length > 0;

  if (current === target && hasBlocks) return false;

  if (current !== target && hasBlocks) {
    const log = buildDayLog({
      logicalDate: current,
      blocks: state.today.blocks,
      quotas: state.schedule.quotas,
      todoIds: state.today.blocks.flatMap((b) => b.todoIds),
      backgroundLoggedMin: state.today.backgroundWindow.loggedMin,
      namaz: state.today.namaz,
      nowMin: 1440,
    });
    dispatch(rollDay(log));

    // Unfinished `must` todos follow you into the new day.
    const mustIds = selectUnfinishedMustIds(state);
    if (mustIds.length > 0) dispatch(rollOver(target, mustIds));
  }

  dispatch(initDay(target, buildDay(target, state.schedule.templates), nowIso));
  return true;
};

/** Rebuild today's blocks from the templates, keeping what you have logged. */
export const rebuildToday = () => (dispatch, getState) => {
  const state = getState();
  const date = state.today.logicalDate;
  const fresh = buildDay(date, state.schedule.templates);
  const previous = new Map(state.today.blocks.map((b) => [b.templateId, b]));
  const merged = fresh.map((block) => {
    const old = previous.get(block.templateId);
    if (!old) return block;
    return {
      ...block,
      actualStart: old.actualStart,
      actualEnd: old.actualEnd,
      runningSince: null,
      status: old.status === 'active' ? 'pending' : old.status,
      loggedMin: old.loggedMin,
      note: old.note,
      todoIds: old.todoIds,
    };
  });
  dispatch(initDay(date, merged, new Date().toISOString()));
};

/** Fetch and cache today's prayer times if they are not already stored. */
export const ensurePrayerTimes = () => async (dispatch, getState) => {
  const state = getState();
  const date = state.today.logicalDate;
  if (state.settings.prayerTimes.byDate[date]) return;
  const { timings, source } = await fetchPrayerTimes(date);
  dispatch(setPrayerTimes(date, timings, source));
};

/**
 * @returns {(dispatch: Function, getState: Function) => {message: string, unplaced: Array}}
 */
export const runAutoFit = () => (dispatch, getState) => {
  const state = getState();
  const nowMin = selectNowMin(state);
  const todos = selectTodayTodos(state);
  const result = fitTodos({
    todos,
    blocks: state.today.blocks,
    nowMin,
    backgroundRemainingMin: backgroundRemaining(state.today.blocks, nowMin),
  });
  dispatch(applyFit(result.assignments));
  return result;
};

/**
 * @param {Object} imported validated slices from parseImport
 */
export const applyImport = (imported) => (dispatch, getState) => {
  if (imported.schedule) dispatch(replaceSchedule(imported.schedule));
  if (imported.todos) dispatch(replaceTodos(imported.todos));
  if (imported.history) dispatch(replaceHistory(imported.history.byDate));
  if (imported.settings) dispatch(replaceSettings(imported.settings));

  const state = getState();
  const nowIso = new Date().toISOString();
  const target = getLogicalDay(nowIso);
  if (imported.today && imported.today.logicalDate === target) {
    dispatch(initDay(target, imported.today.blocks, nowIso));
  } else {
    dispatch(initDay(target, buildDay(target, state.schedule.templates), nowIso));
  }
};

/** Archive today as it stands without waiting for 05:30. Used by /history. */
export const snapshotToday = () => (dispatch, getState) => {
  const state = getState();
  const log = buildDayLog({
    logicalDate: selectLogicalDate(state),
    blocks: state.today.blocks,
    quotas: state.schedule.quotas,
    todoIds: state.today.blocks.flatMap((b) => b.todoIds),
    backgroundLoggedMin: state.today.backgroundWindow.loggedMin,
    namaz: state.today.namaz,
    nowMin: selectNowMin(state),
  });
  dispatch(rollDay(log));
  return log;
};
