/**
 * Timeline geometry. One minute is a fixed number of pixels, except that a
 * 15-minute block still needs to be tappable — so short blocks are given a
 * floor height and everything after them is pushed down.
 *
 * That push means minutes and pixels are no longer a straight multiplication,
 * so the mapping is returned as a piecewise function. The now-line, the hour
 * rail and the background ribbon all go through it, which is why they stay
 * glued to the cards instead of drifting apart.
 */

import { endMin, foreground } from './schedule.js';

/**
 * An expanded card carries a note field, a checklist and a row of controls,
 * which is far more than a 15-minute slice of timeline can hold. Its measured
 * height is passed in so the blocks below it move down to make room — leave
 * them where they are and the next block paints straight over the panel and
 * eats its clicks.
 *
 * @param {import('../models/types.js').BlockInstance[]} blocks
 * @param {{minPx: number, minHeight: number, gap: number,
 *   expandedId?: string|null, expandedHeight?: number}} options
 * @returns {{rows: Array<{block: Object, top: number, height: number}>,
 *   totalHeight: number, minuteToY: (min: number) => number}}
 */
export function layoutTimeline(
  blocks,
  { minPx, minHeight, gap, expandedId = null, expandedHeight = 0 }
) {
  const ordered = foreground(blocks)
    .slice()
    .sort((a, b) => a.startMin - b.startMin);

  const rows = [];
  let cursor = 0;

  for (const block of ordered) {
    const naturalTop = block.startMin * minPx;
    const top = Math.max(naturalTop, cursor);
    const claimed = block.id === expandedId ? expandedHeight : 0;
    const height = Math.max(block.durationMin * minPx, minHeight, claimed);
    rows.push({ block, top, height });
    cursor = top + height + gap;
  }

  const totalHeight = Math.max(cursor, 1440 * minPx);

  /** @type {Array<[number, number]>} minute → y */
  const stops = [[0, 0]];
  for (const row of rows) {
    stops.push([row.block.startMin, row.top]);
    stops.push([endMin(row.block), row.top + row.height]);
  }
  stops.push([1440, totalHeight]);
  stops.sort((a, b) => a[0] - b[0] || a[1] - b[1]);

  /**
   * @param {number} min
   * @returns {number} y in px
   */
  const minuteToY = (min) => {
    const m = Math.min(1440, Math.max(0, min));
    for (let i = 0; i < stops.length - 1; i += 1) {
      const [fromMin, fromY] = stops[i];
      const [toMin, toY] = stops[i + 1];
      if (m >= fromMin && m <= toMin) {
        if (toMin === fromMin) return toY;
        return fromY + ((m - fromMin) / (toMin - fromMin)) * (toY - fromY);
      }
    }
    return totalHeight;
  };

  return { rows, totalHeight, minuteToY };
}

/**
 * Minutes-since-05:30 at which each wall-clock hour falls, for the rail.
 * @returns {number[]}
 */
export function hourMarks() {
  const marks = [];
  for (let m = 0; m <= 1440; m += 60) {
    // 05:30 is not on the hour, so the first mark sits 30 minutes in.
    const shifted = m === 0 ? 0 : m - 30;
    if (shifted >= 0 && shifted <= 1440) marks.push(shifted);
  }
  return marks;
}
