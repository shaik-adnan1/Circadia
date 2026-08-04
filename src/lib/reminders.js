/**
 * The escalation ladder. Pure planning — given a day and the settings, produce
 * every reminder that day will ever fire, with the instant it is due. The hook
 * that consumes this decides what has already happened.
 *
 *   Nudge  — 10 min before a block starts.
 *   Start  — 2 min after a block starts, if it is still untouched.
 *   Drift  — 25% past a block's end, still unfinished. Sticky, shows knock-on.
 *   Breach — not scheduled; recomputed from the quotas on every tick.
 */

import { cascadeShift, endMin, foreground, knockOnMessage } from './schedule.js';
import { FIXED_ALARMS } from './seed.js';
import { clockLabel, fmtDuration, minuteToInstant, parseClock } from './time.js';

/** Grace after a block's start before the Start tier fires. */
const START_GRACE_MIN = 2;

/** Fraction of a block's duration it may run over before Drift fires. */
const DRIFT_FRACTION = 0.25;

/**
 * @param {Object} args
 * @param {import('../models/types.js').BlockInstance[]} args.blocks
 * @param {string} args.logicalDate
 * @param {Object} args.reminders settings.reminders
 * @param {Object.<string,string>|null} args.prayerTimes
 * @returns {import('../models/types.js').ReminderEvent[]} sorted by time
 */
export function planReminders({ blocks, logicalDate, reminders, prayerTimes }) {
  /** @type {import('../models/types.js').ReminderEvent[]} */
  const events = [];
  if (!reminders.enabled) return events;

  const at = (min) => minuteToInstant(logicalDate, min).getTime();

  for (const block of foreground(blocks)) {
    if (block.status === 'done' || block.status === 'skipped') continue;

    if (reminders.nudge && block.startMin - reminders.leadMin >= 0) {
      events.push({
        id: `${block.id}:nudge`,
        tier: 'nudge',
        at: at(block.startMin - reminders.leadMin),
        title: `${block.title} in ${reminders.leadMin}.`,
        body: `${clockLabel(block.startMin)} – ${clockLabel(endMin(block))}`,
        blockId: block.id,
        sticky: false,
      });
    }

    if (reminders.start) {
      events.push({
        id: `${block.id}:start`,
        tier: 'start',
        at: at(block.startMin + START_GRACE_MIN),
        title: `${block.title} started ${START_GRACE_MIN} minutes ago.`,
        body: `Planned ${fmtDuration(block.durationMin)}, ending ${clockLabel(endMin(block))}.`,
        blockId: block.id,
        sticky: false,
        requiresUnstarted: true,
      });
    }

    if (reminders.drift) {
      const overMin = Math.max(5, Math.round(block.durationMin * DRIFT_FRACTION));
      const { moved } = cascadeShift(blocks, block.id, overMin);
      events.push({
        id: `${block.id}:drift`,
        tier: 'drift',
        at: at(endMin(block) + overMin),
        title: `${block.title} is running over.`,
        body: knockOnMessage(block, overMin, moved),
        blockId: block.id,
        sticky: true,
        requiresUnfinished: true,
      });
    }
  }

  if (reminders.alarms) {
    for (const alarm of FIXED_ALARMS) {
      events.push({
        id: `alarm:${alarm.id}`,
        tier: 'alarm',
        at: at(parseClock(alarm.at)),
        title: alarm.title,
        body: alarm.body,
        blockId: null,
        sticky: alarm.id === 'hard-stop',
      });
    }
  }

  if (reminders.prayerAlarms && prayerTimes) {
    for (const [name, clock] of Object.entries(prayerTimes)) {
      events.push({
        id: `prayer:${name}`,
        tier: 'alarm',
        at: at(parseClock(clock)),
        title: `${name} — ${clock}`,
        body: 'Prayer time.',
        blockId: null,
        sticky: false,
      });
    }
  }

  return events.sort((a, b) => a.at - b.at);
}

/**
 * Whether an event is still worth firing given the block's current state.
 * @param {import('../models/types.js').ReminderEvent & {requiresUnstarted?: boolean, requiresUnfinished?: boolean}} event
 * @param {import('../models/types.js').BlockInstance[]} blocks
 * @returns {boolean}
 */
export function eventStillRelevant(event, blocks) {
  if (!event.blockId) return true;
  const block = blocks.find((b) => b.id === event.blockId);
  if (!block) return false;
  if (event.requiresUnstarted) {
    return block.status === 'pending' || block.status === 'missed';
  }
  if (event.requiresUnfinished) {
    return block.status !== 'done' && block.status !== 'skipped';
  }
  return block.status !== 'done' && block.status !== 'skipped';
}

/**
 * Sleep and meetings silence the ladder. Breaches, and the fixed wake alarms
 * that exist precisely to interrupt sleep, still get through.
 *
 * @param {import('../models/types.js').ReminderEvent} event
 * @param {import('../models/types.js').BlockInstance|null} currentBlock
 * @returns {boolean}
 */
export function isSilenced(event, currentBlock) {
  if (!currentBlock) return false;
  if (event.tier === 'breach' || event.tier === 'alarm') return false;
  return currentBlock.category === 'sleep' || currentBlock.category === 'meeting';
}

/**
 * Notification action buttons, per tier.
 * @param {import('../models/types.js').ReminderEvent} event
 * @param {number} snoozeMin
 */
export function actionsFor(event, snoozeMin) {
  if (event.tier === 'start') {
    return [
      { action: 'start', title: 'Start' },
      { action: 'snooze', title: `Snooze ${snoozeMin}` },
    ];
  }
  if (event.tier === 'drift') {
    return [
      { action: 'done', title: 'Done' },
      { action: 'extend', title: '+15 min' },
    ];
  }
  return [];
}
