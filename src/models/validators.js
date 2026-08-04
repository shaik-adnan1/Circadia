/**
 * Runtime validation for everything that crosses an I/O boundary: IndexedDB
 * rehydration, JSON import, and the Aladhan API.
 *
 * The contract is: never throw, never return a half-shape. Either you get a
 * clean object back or you get null and the caller falls back to a fresh day.
 * A malformed persisted blob must not white-screen the app.
 */

import { BLOCK_STATUSES, CATEGORIES, PRIORITIES, WEEKDAYS } from './types.js';

const isObj = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = (v) => typeof v === 'string';
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const isBool = (v) => typeof v === 'boolean';
const isArr = Array.isArray;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const CLOCK_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export const isLogicalDate = (v) => isStr(v) && DATE_RE.test(v);

const clampMin = (v, fallback, max = 1440) =>
  isNum(v) ? Math.min(max, Math.max(0, Math.round(v))) : fallback;

/**
 * @param {unknown} raw
 * @returns {import('./types.js').BlockTemplate|null}
 */
export function validateTemplate(raw) {
  if (!isObj(raw)) return null;
  if (!isStr(raw.id) || !raw.id) return null;
  if (!isStr(raw.title)) return null;
  if (!CATEGORIES.includes(raw.category)) return null;
  const days = isArr(raw.days) ? raw.days.filter((d) => WEEKDAYS.includes(d)) : [];
  if (days.length === 0) return null;
  const durationMin = clampMin(raw.durationMin, 0);
  if (durationMin <= 0) return null;
  return {
    id: raw.id,
    title: raw.title.slice(0, 120),
    category: raw.category,
    layer: raw.layer === 'background' ? 'background' : 'foreground',
    startMin: clampMin(raw.startMin, 0, 1439),
    durationMin,
    days,
    quotaKey: isStr(raw.quotaKey) ? raw.quotaKey : undefined,
    locked: isBool(raw.locked) ? raw.locked : false,
  };
}

/**
 * @param {unknown} raw
 * @returns {import('./types.js').BlockInstance|null}
 */
export function validateBlockInstance(raw) {
  if (!isObj(raw)) return null;
  if (!isStr(raw.id) || !isStr(raw.templateId)) return null;
  if (!isLogicalDate(raw.logicalDate)) return null;
  if (!CATEGORIES.includes(raw.category)) return null;
  const durationMin = clampMin(raw.durationMin, 0);
  if (durationMin <= 0) return null;
  return {
    id: raw.id,
    templateId: raw.templateId,
    logicalDate: raw.logicalDate,
    title: isStr(raw.title) ? raw.title.slice(0, 120) : raw.templateId,
    category: raw.category,
    layer: raw.layer === 'background' ? 'background' : 'foreground',
    quotaKey: isStr(raw.quotaKey) ? raw.quotaKey : undefined,
    locked: isBool(raw.locked) ? raw.locked : false,
    startMin: clampMin(raw.startMin, 0, 1439),
    durationMin,
    plannedStart: isStr(raw.plannedStart) ? raw.plannedStart : new Date().toISOString(),
    plannedEnd: isStr(raw.plannedEnd) ? raw.plannedEnd : new Date().toISOString(),
    actualStart: isStr(raw.actualStart) ? raw.actualStart : null,
    actualEnd: isStr(raw.actualEnd) ? raw.actualEnd : null,
    runningSince: isStr(raw.runningSince) ? raw.runningSince : null,
    status: BLOCK_STATUSES.includes(raw.status) ? raw.status : 'pending',
    loggedMin: isNum(raw.loggedMin) ? Math.max(0, Math.round(raw.loggedMin)) : 0,
    note: isStr(raw.note) ? raw.note.slice(0, 2000) : '',
    todoIds: isArr(raw.todoIds) ? raw.todoIds.filter(isStr) : [],
  };
}

/**
 * @param {unknown} raw
 * @returns {import('./types.js').Todo|null}
 */
export function validateTodo(raw) {
  if (!isObj(raw)) return null;
  if (!isStr(raw.id) || !raw.id) return null;
  if (!isStr(raw.title) || !raw.title.trim()) return null;
  return {
    id: raw.id,
    title: raw.title.slice(0, 200),
    category: CATEGORIES.includes(raw.category) ? raw.category : 'career',
    estMin: isNum(raw.estMin) ? Math.min(600, Math.max(5, Math.round(raw.estMin))) : 30,
    priority: PRIORITIES.includes(raw.priority) ? raw.priority : 'should',
    pinnedBlockId: isStr(raw.pinnedBlockId) ? raw.pinnedBlockId : null,
    done: isBool(raw.done) ? raw.done : false,
    createdOn: isLogicalDate(raw.createdOn) ? raw.createdOn : '1970-01-01',
    rolledCount: isNum(raw.rolledCount) ? Math.max(0, Math.round(raw.rolledCount)) : 0,
  };
}

/**
 * @param {unknown} raw
 * @returns {import('./types.js').DayLog|null}
 */
export function validateDayLog(raw) {
  if (!isObj(raw) || !isLogicalDate(raw.logicalDate)) return null;
  const blocks = isArr(raw.blocks)
    ? raw.blocks.map(validateBlockInstance).filter(Boolean)
    : [];
  const quotas = {};
  if (isObj(raw.quotas)) {
    for (const [key, value] of Object.entries(raw.quotas)) {
      if (!isObj(value)) continue;
      quotas[key] = {
        targetMin: isNum(value.targetMin) ? value.targetMin : 0,
        loggedMin: isNum(value.loggedMin) ? value.loggedMin : 0,
      };
    }
  }
  return {
    logicalDate: raw.logicalDate,
    blocks,
    todoIds: isArr(raw.todoIds) ? raw.todoIds.filter(isStr) : [],
    quotas,
    sleepMin: isNum(raw.sleepMin) ? raw.sleepMin : 0,
    sleepTargetMin: isNum(raw.sleepTargetMin) ? raw.sleepTargetMin : 360,
    adherencePct: isNum(raw.adherencePct) ? Math.min(100, Math.max(0, raw.adherencePct)) : 0,
    namazCount: isNum(raw.namazCount) ? Math.min(5, Math.max(0, raw.namazCount)) : 0,
  };
}

/**
 * @param {unknown} raw
 * @returns {Object.<string, import('./types.js').QuotaDef>}
 */
export function validateQuotas(raw) {
  if (!isObj(raw)) return {};
  const out = {};
  for (const [key, value] of Object.entries(raw)) {
    if (!isObj(value)) continue;
    const def = {
      type: value.type === 'weeklyAverage' ? 'weeklyAverage' : 'daily',
    };
    if (isNum(value.targetHours)) def.targetHours = Math.max(0, value.targetHours);
    if (isNum(value.targetCount)) def.targetCount = Math.max(0, Math.round(value.targetCount));
    if (value.layer === 'background') def.layer = 'background';
    if (isArr(value.days)) def.days = value.days.filter((d) => WEEKDAYS.includes(d));
    if (isStr(value.note)) def.note = value.note.slice(0, 200);
    if (def.targetHours === undefined && def.targetCount === undefined) continue;
    out[key] = def;
  }
  return out;
}

/**
 * Aladhan returns `data.timings` as `{ Fajr: '05:12 (IST)', ... }`.
 * Anything that does not parse into five clock strings is rejected wholesale.
 *
 * @param {unknown} raw
 * @returns {Object.<string, string>|null}
 */
export function validatePrayerResponse(raw) {
  if (!isObj(raw) || !isObj(raw.data) || !isObj(raw.data.timings)) return null;
  const wanted = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
  const out = {};
  for (const key of wanted) {
    const value = raw.data.timings[key];
    if (!isStr(value)) return null;
    const clock = value.trim().split(' ')[0];
    if (!CLOCK_RE.test(clock)) return null;
    out[key] = clock;
  }
  return out;
}

/**
 * The whole-store gate used by redux-persist rehydration and JSON import.
 * Each slice is validated independently: one corrupt slice loses that slice,
 * not the entire history.
 *
 * @param {unknown} raw
 * @returns {{state: Object, warnings: string[]}}
 */
export function validatePersistedShape(raw) {
  const warnings = [];
  const state = {};
  if (!isObj(raw)) return { state, warnings: ['Stored data was not an object.'] };

  if (isObj(raw.schedule)) {
    const templates = isArr(raw.schedule.templates)
      ? raw.schedule.templates.map(validateTemplate).filter(Boolean)
      : [];
    if (templates.length === 0) {
      warnings.push('Saved schedule was unreadable. Reset to the default schedule.');
    } else {
      state.schedule = {
        templates,
        quotas: validateQuotas(raw.schedule.quotas),
      };
    }
  }

  if (isObj(raw.todos)) {
    const byId = {};
    const source = isObj(raw.todos.byId) ? raw.todos.byId : {};
    for (const value of Object.values(source)) {
      const todo = validateTodo(value);
      if (todo) byId[todo.id] = todo;
    }
    const allIds = isArr(raw.todos.allIds)
      ? raw.todos.allIds.filter((id) => byId[id])
      : Object.keys(byId);
    for (const id of Object.keys(byId)) if (!allIds.includes(id)) allIds.push(id);
    state.todos = { byId, allIds };
  }

  if (isObj(raw.history)) {
    const byDate = {};
    const source = isObj(raw.history.byDate) ? raw.history.byDate : {};
    let dropped = 0;
    for (const [date, value] of Object.entries(source)) {
      const log = validateDayLog(value);
      if (log && isLogicalDate(date)) byDate[date] = log;
      else dropped += 1;
    }
    if (dropped > 0) warnings.push(`Dropped ${dropped} unreadable day(s) from history.`);
    state.history = { byDate };
  }

  if (isObj(raw.settings)) {
    state.settings = raw.settings;
  }

  if (isObj(raw.today) && isLogicalDate(raw.today.logicalDate)) {
    const blocks = isArr(raw.today.blocks)
      ? raw.today.blocks.map(validateBlockInstance).filter(Boolean)
      : [];
    if (blocks.length > 0) {
      state.today = {
        logicalDate: raw.today.logicalDate,
        blocks,
        activeBlockId: null,
        backgroundWindow: isObj(raw.today.backgroundWindow)
          ? {
              loggedMin: isNum(raw.today.backgroundWindow.loggedMin)
                ? Math.max(0, raw.today.backgroundWindow.loggedMin)
                : 0,
              runningSince: isStr(raw.today.backgroundWindow.runningSince)
                ? raw.today.backgroundWindow.runningSince
                : null,
            }
          : { loggedMin: 0, runningSince: null },
        namaz: isObj(raw.today.namaz) ? raw.today.namaz : {},
        lastTickAt: isStr(raw.today.lastTickAt) ? raw.today.lastTickAt : null,
      };
    } else {
      warnings.push("Today's blocks were unreadable. Rebuilt from the schedule.");
    }
  }

  return { state, warnings };
}
