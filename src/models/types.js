/**
 * Circadia shared object shapes.
 *
 * This project is plain JavaScript on purpose. These typedefs are documentation
 * and editor hints only — nothing here exists at runtime. Anything crossing an
 * I/O boundary (JSON import, IndexedDB rehydration, the Aladhan API) must go
 * through `src/models/validators.js` as well; typedefs do not protect you there.
 */

/**
 * @typedef {'sleep'|'faith'|'body'|'home'|'transit'|'teaching'
 *          |'career'|'meeting'|'bhaijan'|'project'|'office'} Category
 */

/** @typedef {'foreground'|'background'} Layer */

/** @typedef {'pending'|'active'|'done'|'partial'|'missed'|'skipped'} BlockStatus */

/** @typedef {'must'|'should'|'could'} Priority */

/** @typedef {'Mon'|'Tue'|'Wed'|'Thu'|'Fri'|'Sat'|'Sun'} WeekdayCode */

/**
 * A repeating slot in the fixed schedule. User-editable on /plan, persisted.
 *
 * @typedef {Object} BlockTemplate
 * @property {string}        id
 * @property {string}        title
 * @property {Category}      category
 * @property {Layer}         layer
 * @property {number}        startMin      minutes from 05:30 logical day start (0..1439)
 * @property {number}        durationMin
 * @property {WeekdayCode[]} days          weekdays this template applies to
 * @property {string=}       quotaKey      which quota this block feeds
 * @property {boolean}       locked        meetings & classes can't be auto-moved
 */

/**
 * One template materialised for one logical day. This is what the user acts on.
 *
 * `runningSince` is an extension to the spec's shape: it is the wall-clock
 * instant the current accrual session began, and is what makes "refresh
 * mid-block resumes with correct elapsed time" work. It is reconciled against
 * `today.lastTickAt` on rehydrate so a closed browser never accrues hours.
 *
 * @typedef {Object} BlockInstance
 * @property {string}      id
 * @property {string}      templateId
 * @property {string}      logicalDate    'yyyy-MM-dd'
 * @property {string}      title
 * @property {Category}    category
 * @property {Layer}       layer
 * @property {string=}     quotaKey
 * @property {boolean}     locked
 * @property {number}      startMin       minutes from 05:30, after any cascade shift
 * @property {number}      durationMin    planned duration, after any +15 extensions
 * @property {string}      plannedStart   ISO
 * @property {string}      plannedEnd     ISO
 * @property {string|null} actualStart    ISO
 * @property {string|null} actualEnd      ISO
 * @property {string|null} runningSince   ISO, non-null only while accruing
 * @property {BlockStatus} status
 * @property {number}      loggedMin
 * @property {string}      note
 * @property {string[]}    todoIds
 */

/**
 * @typedef {Object} Todo
 * @property {string}      id
 * @property {string}      title
 * @property {Category}    category
 * @property {number}      estMin
 * @property {Priority}    priority
 * @property {string|null} pinnedBlockId
 * @property {boolean}     done
 * @property {string}      createdOn      logical date 'yyyy-MM-dd'
 * @property {number}      rolledCount
 */

/**
 * @typedef {Object} QuotaProgress
 * @property {number} targetMin
 * @property {number} loggedMin
 */

/**
 * A finished day, frozen into history.
 *
 * @typedef {Object} DayLog
 * @property {string}                        logicalDate
 * @property {BlockInstance[]}               blocks
 * @property {string[]}                      todoIds
 * @property {Object.<string, QuotaProgress>} quotas
 * @property {number}                        sleepMin
 * @property {number}                        sleepTargetMin  pro-rated while the day is live
 * @property {number}                        adherencePct
 * @property {number}                        namazCount
 */

/**
 * A quota definition. `daily` targets are scored against the same day;
 * `weeklyAverage` targets are scored against a 7-day rolling window.
 *
 * @typedef {Object} QuotaDef
 * @property {number=}       targetHours
 * @property {number=}       targetCount
 * @property {'daily'|'weeklyAverage'} type
 * @property {Layer=}        layer
 * @property {WeekdayCode[]=} days
 * @property {string=}       note
 */

/**
 * @typedef {Object} ReminderEvent
 * @property {string} id
 * @property {'nudge'|'start'|'drift'|'breach'|'alarm'} tier
 * @property {number} at        epoch ms
 * @property {string} title
 * @property {string} body
 * @property {string|null} blockId
 */

export const CATEGORIES = /** @type {Category[]} */ ([
  'sleep',
  'faith',
  'body',
  'home',
  'transit',
  'teaching',
  'career',
  'meeting',
  'bhaijan',
  'project',
  'office',
]);

export const CATEGORY_LABELS = {
  sleep: 'Sleep',
  faith: 'Faith',
  body: 'Body',
  home: 'Home',
  transit: 'Transit',
  teaching: 'Teaching',
  career: 'Career',
  meeting: 'Meeting',
  bhaijan: "Bhaijan's work",
  project: 'Project',
  office: 'Office',
};

export const BLOCK_STATUSES = /** @type {BlockStatus[]} */ ([
  'pending',
  'active',
  'done',
  'partial',
  'missed',
  'skipped',
]);

export const PRIORITIES = /** @type {Priority[]} */ (['must', 'should', 'could']);

export const WEEKDAYS = /** @type {WeekdayCode[]} */ ([
  'Mon',
  'Tue',
  'Wed',
  'Thu',
  'Fri',
  'Sat',
  'Sun',
]);

export const PRAYERS = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
