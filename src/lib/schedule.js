/**
 * Turning templates into a real day, and keeping that day coherent when it
 * slips. Pure functions only — no store access, no Date.now() unless passed in.
 */

import { iso, minuteToInstant, weekdayOf, clockLabel, fmtDuration } from './time.js';

/** @param {import('../models/types.js').BlockInstance} b */
export const endMin = (b) => b.startMin + b.durationMin;

/**
 * Materialise one logical day from the template set.
 *
 * @param {string} logicalDate
 * @param {import('../models/types.js').BlockTemplate[]} templates
 * @returns {import('../models/types.js').BlockInstance[]}
 */
export function buildDay(logicalDate, templates) {
  const weekday = weekdayOf(logicalDate);
  return templates
    .filter((t) => t.days.includes(weekday))
    .map((t) => instanceFromTemplate(t, logicalDate))
    .sort(sortBlocks);
}

/**
 * @param {import('../models/types.js').BlockTemplate} t
 * @param {string} logicalDate
 * @returns {import('../models/types.js').BlockInstance}
 */
export function instanceFromTemplate(t, logicalDate) {
  return {
    id: `${logicalDate}:${t.id}`,
    templateId: t.id,
    logicalDate,
    title: t.title,
    category: t.category,
    layer: t.layer,
    quotaKey: t.quotaKey,
    locked: Boolean(t.locked),
    startMin: t.startMin,
    durationMin: t.durationMin,
    plannedStart: iso(minuteToInstant(logicalDate, t.startMin)),
    plannedEnd: iso(minuteToInstant(logicalDate, t.startMin + t.durationMin)),
    actualStart: null,
    actualEnd: null,
    runningSince: null,
    status: 'pending',
    loggedMin: 0,
    note: '',
    todoIds: [],
  };
}

/**
 * Background windows sort after foreground at the same minute so the
 * foreground lane always wins the "what am I doing" question.
 */
export function sortBlocks(a, b) {
  if (a.layer !== b.layer) return a.layer === 'foreground' ? -1 : 1;
  if (a.startMin !== b.startMin) return a.startMin - b.startMin;
  return a.durationMin - b.durationMin;
}

/** @param {import('../models/types.js').BlockInstance} b */
export function refreshPlanned(b) {
  return {
    ...b,
    plannedStart: iso(minuteToInstant(b.logicalDate, b.startMin)),
    plannedEnd: iso(minuteToInstant(b.logicalDate, b.startMin + b.durationMin)),
  };
}

export const foreground = (blocks) => blocks.filter((b) => b.layer === 'foreground');
export const background = (blocks) => blocks.filter((b) => b.layer === 'background');

/**
 * Extending a block pushes what follows it, but locked blocks (meetings,
 * classes) do not move. The push therefore eats slack until it reaches a
 * locked block; whatever is left over is absorbed by shrinking the last
 * movable block, down to a 5 minute floor. Returns the new blocks plus a
 * description of what changed, which the Drift notification reuses verbatim.
 *
 * @param {import('../models/types.js').BlockInstance[]} blocks
 * @param {string} fromBlockId
 * @param {number} deltaMin
 * @returns {{blocks: import('../models/types.js').BlockInstance[], moved: Array<{id: string, title: string, startMin: number}>, squeezed: string[]}}
 */
export function cascadeShift(blocks, fromBlockId, deltaMin) {
  const fg = foreground(blocks).slice().sort(sortBlocks);
  const bg = background(blocks);
  const index = fg.findIndex((b) => b.id === fromBlockId);
  if (index === -1 || deltaMin === 0) return { blocks, moved: [], squeezed: [] };

  const out = fg.map((b) => ({ ...b }));
  out[index].durationMin = Math.max(5, out[index].durationMin + deltaMin);

  const moved = [];
  const squeezed = [];
  let carry = deltaMin;

  for (let i = index + 1; i < out.length && carry !== 0; i += 1) {
    const b = out[i];
    const prevEnd = endMin(out[i - 1]);

    if (b.locked) {
      // Cannot move. Steal the overlap back from the previous movable block.
      const overlap = prevEnd - b.startMin;
      if (overlap > 0) {
        for (let j = i - 1; j > index && overlap > 0; j -= 1) {
          const donor = out[j];
          if (donor.locked) continue;
          const shrink = Math.min(overlap, donor.durationMin - 5);
          if (shrink > 0) {
            donor.durationMin -= shrink;
            if (!squeezed.includes(donor.title)) squeezed.push(donor.title);
          }
          break;
        }
        // Re-pack everything between index+1 and i against the new end.
        let cursor = endMin(out[index]);
        for (let j = index + 1; j < i; j += 1) {
          if (out[j].locked) {
            cursor = endMin(out[j]);
            continue;
          }
          out[j].startMin = Math.max(out[j].startMin, cursor);
          cursor = endMin(out[j]);
        }
      }
      carry = 0;
      break;
    }

    const gap = b.startMin - prevEnd;
    if (gap >= 0) {
      carry = 0;
      break;
    }
    b.startMin += -gap;
    moved.push({
      id: b.id,
      title: b.title,
      startMin: b.startMin,
      durationMin: b.durationMin,
    });
    carry = -gap;
  }

  const rebuilt = [...out.map(refreshPlanned), ...bg].sort(sortBlocks);
  return { blocks: rebuilt, moved, squeezed };
}

/**
 * Plain-language knock-on for the Drift tier.
 *
 * @param {import('../models/types.js').BlockInstance} block
 * @param {number} overMin
 * @param {Array<{title: string, startMin: number, durationMin: number}>} moved
 * @returns {string}
 */
export function knockOnMessage(block, overMin, moved) {
  const head = `${block.title} is ${fmtDuration(overMin)} over.`;
  if (moved.length === 0) return `${head} Nothing after it has moved yet.`;
  const last = moved[moved.length - 1];
  return `${head} ${last.title} now ends ${clockLabel(last.startMin + last.durationMin)}.`;
}

/**
 * Which foreground block owns a given minute of the day.
 * @param {import('../models/types.js').BlockInstance[]} blocks
 * @param {number} nowMin
 * @returns {import('../models/types.js').BlockInstance|null}
 */
export function blockAtMinute(blocks, nowMin) {
  return (
    foreground(blocks).find((b) => nowMin >= b.startMin && nowMin < endMin(b)) || null
  );
}

/**
 * @param {import('../models/types.js').BlockInstance[]} blocks
 * @param {number} nowMin
 * @returns {import('../models/types.js').BlockInstance|null}
 */
export function backgroundAtMinute(blocks, nowMin) {
  return background(blocks).find((b) => nowMin >= b.startMin && nowMin < endMin(b)) || null;
}

/**
 * @param {import('../models/types.js').BlockInstance[]} blocks
 * @param {number} nowMin
 * @returns {import('../models/types.js').BlockInstance|null}
 */
export function nextBlockAfter(blocks, nowMin) {
  return foreground(blocks).find((b) => b.startMin > nowMin) || null;
}

/**
 * A block that ran out of time without being touched is `missed`; one that
 * logged some time but not enough is `partial`. Called on every tick.
 *
 * @param {import('../models/types.js').BlockInstance} b
 * @param {number} nowMin
 * @returns {import('../models/types.js').BlockStatus}
 */
export function settleStatus(b, nowMin) {
  if (b.status === 'done' || b.status === 'skipped' || b.status === 'active') return b.status;
  if (nowMin < endMin(b)) return b.status;
  if (b.loggedMin <= 0) return 'missed';
  if (b.loggedMin >= b.durationMin * 0.75) return 'done';
  return 'partial';
}

/**
 * Adherence: share of the day's foreground minutes actually accounted for.
 * Skipped blocks are excluded from the denominator — you decided not to do
 * them, that is not the same as failing them.
 *
 * @param {import('../models/types.js').BlockInstance[]} blocks
 * @returns {number} 0..100
 */
export function adherencePct(blocks) {
  const relevant = foreground(blocks).filter((b) => b.status !== 'skipped');
  const planned = relevant.reduce((sum, b) => sum + b.durationMin, 0);
  if (planned === 0) return 0;
  const logged = relevant.reduce((sum, b) => sum + Math.min(b.loggedMin, b.durationMin), 0);
  return Math.round((logged / planned) * 100);
}

/**
 * Sleep is the one category you do not sit there logging. A sleep block that
 * has passed and was never marked missed or skipped counts as slept-as-planned;
 * anything you actually logged overrides that. Without this rule the debt
 * ledger reads −6h every single day and tells you nothing.
 *
 * @param {import('../models/types.js').BlockInstance[]} blocks
 * @param {number} nowMin how far into the day we are; use 1440 for a finished day
 * @returns {number}
 */
export function sleepMinutes(blocks, nowMin = 1440) {
  return blocks
    .filter((b) => b.category === 'sleep' && b.layer === 'foreground')
    .reduce((sum, b) => {
      if (b.status === 'missed' || b.status === 'skipped') return sum;
      if (b.loggedMin > 0) return sum + b.loggedMin;
      if (nowMin >= endMin(b)) return sum + b.durationMin;
      if (nowMin > b.startMin) return sum + (nowMin - b.startMin);
      return sum;
    }, 0);
}
