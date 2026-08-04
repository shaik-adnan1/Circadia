/**
 * "Fit my todos": pack the flexible layer into whatever the fixed skeleton has
 * left. Pinned todos are honoured first, then must → should → could, longest
 * first inside each band so the awkward items get placed while there is still
 * room.
 *
 * The background office window is offered as capacity too, but only to `office`
 * todos, and only for the part of it that no foreground block already owns.
 */

import { endMin, foreground } from './schedule.js';
import { fmtDuration } from './time.js';

const PRIORITY_RANK = { must: 0, should: 1, could: 2 };

/** Categories a todo of category X may also be placed into. */
const COMPATIBLE = {
  career: ['career'],
  project: ['project'],
  office: ['office'],
  bhaijan: ['bhaijan'],
  teaching: ['teaching'],
  body: ['body'],
  faith: ['faith'],
  home: ['home'],
  transit: ['transit'],
  sleep: [],
  meeting: ['meeting'],
};

/**
 * @param {Object} args
 * @param {import('../models/types.js').Todo[]} args.todos
 * @param {import('../models/types.js').BlockInstance[]} args.blocks
 * @param {number} args.nowMin
 * @param {number} args.backgroundRemainingMin
 * @returns {{assignments: Object.<string, string>, unplaced: import('../models/types.js').Todo[],
 *   shortfallMin: number, message: string}}
 */
export function fitTodos({ todos, blocks, nowMin, backgroundRemainingMin = 0 }) {
  const candidates = todos.filter((t) => !t.done);

  /** Remaining minutes per block, keyed by block id. */
  /** @type {Map<string, number>} */
  const capacity = new Map();
  const placeable = foreground(blocks).filter(
    (b) => b.status !== 'done' && b.status !== 'skipped' && endMin(b) > nowMin
  );
  for (const block of placeable) {
    if (block.category === 'sleep') continue;
    const usable = Math.max(0, endMin(block) - Math.max(block.startMin, nowMin));
    capacity.set(block.id, usable);
  }

  const backgroundBlock = blocks.find((b) => b.layer === 'background');
  if (backgroundBlock && backgroundRemainingMin > 0) {
    capacity.set(backgroundBlock.id, backgroundRemainingMin);
  }

  /** @type {Object.<string, string>} */
  const assignments = {};

  // Pinned first — the user already decided, capacity or not.
  for (const todo of candidates) {
    if (!todo.pinnedBlockId) continue;
    if (!capacity.has(todo.pinnedBlockId)) continue;
    assignments[todo.id] = todo.pinnedBlockId;
    capacity.set(todo.pinnedBlockId, capacity.get(todo.pinnedBlockId) - todo.estMin);
  }

  const queue = candidates
    .filter((t) => !assignments[t.id])
    .sort((a, b) => {
      const rank = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
      if (rank !== 0) return rank;
      return b.estMin - a.estMin;
    });

  const ordered = placeable.slice().sort((a, b) => a.startMin - b.startMin);
  /** @type {import('../models/types.js').Todo[]} */
  const unplaced = [];

  for (const todo of queue) {
    const compatible = COMPATIBLE[todo.category] || [todo.category];
    let target = ordered.find(
      (b) => compatible.includes(b.category) && (capacity.get(b.id) || 0) >= todo.estMin
    );

    if (!target && backgroundBlock && compatible.includes('office')) {
      if ((capacity.get(backgroundBlock.id) || 0) >= todo.estMin) target = backgroundBlock;
    }

    // A `must` outranks category tidiness: put it anywhere unlocked that fits.
    if (!target && todo.priority === 'must') {
      target = ordered.find(
        (b) => !b.locked && b.category !== 'sleep' && (capacity.get(b.id) || 0) >= todo.estMin
      );
    }

    if (!target) {
      unplaced.push(todo);
      continue;
    }
    assignments[todo.id] = target.id;
    capacity.set(target.id, (capacity.get(target.id) || 0) - todo.estMin);
  }

  const shortfallMin = unplaced.reduce((sum, t) => sum + t.estMin, 0);
  const message =
    unplaced.length === 0
      ? `Placed ${Object.keys(assignments).length} todo${
          Object.keys(assignments).length === 1 ? '' : 's'
        }.`
      : `No room today — ${fmtDuration(shortfallMin)} short. Move to tomorrow or drop a "could".`;

  return { assignments, unplaced, shortfallMin, message };
}

/**
 * Minutes of the background window that are still ahead of you.
 * @param {import('../models/types.js').BlockInstance[]} blocks
 * @param {number} nowMin
 * @returns {number}
 */
export function backgroundRemaining(blocks, nowMin) {
  const bg = blocks.find((b) => b.layer === 'background');
  if (!bg) return 0;
  return Math.max(0, endMin(bg) - Math.max(bg.startMin, nowMin));
}
