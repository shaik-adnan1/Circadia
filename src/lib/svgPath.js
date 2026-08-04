/**
 * Path builders for the hand-rolled charts. Catmull-Rom converted to cubic
 * Béziers, which gives a curve that actually passes through its data points —
 * a smoothed line that misses its own values is a lie.
 */

/**
 * @param {Array<[number, number]>} points
 * @returns {string} an open path
 */
export function smoothLine(points) {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0][0]} ${points[0][1]}`;

  const p = points;
  let d = `M ${p[0][0].toFixed(2)} ${p[0][1].toFixed(2)}`;

  for (let i = 0; i < p.length - 1; i += 1) {
    const p0 = p[i - 1] || p[i];
    const p1 = p[i];
    const p2 = p[i + 1];
    const p3 = p[i + 2] || p2;

    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;

    d += ` C ${c1x.toFixed(2)} ${c1y.toFixed(2)}, ${c2x.toFixed(2)} ${c2y.toFixed(
      2
    )}, ${p2[0].toFixed(2)} ${p2[1].toFixed(2)}`;
  }

  return d;
}

/**
 * A closed area between a smoothed curve and a flat baseline.
 * @param {Array<[number, number]>} points
 * @param {number} baselineY
 * @returns {string}
 */
export function smoothArea(points, baselineY) {
  if (points.length === 0) return '';
  const line = smoothLine(points);
  const first = points[0];
  const last = points[points.length - 1];
  return `${line} L ${last[0].toFixed(2)} ${baselineY.toFixed(2)} L ${first[0].toFixed(
    2
  )} ${baselineY.toFixed(2)} Z`;
}

/**
 * A closed ribbon between two smoothed edges. `bottom` is walked in reverse so
 * the fill has no crossing.
 * @param {Array<[number, number]>} top
 * @param {Array<[number, number]>} bottom
 * @returns {string}
 */
export function ribbonPath(top, bottom) {
  if (top.length === 0 || bottom.length === 0) return '';
  const forward = smoothLine(top);
  const backward = smoothLine(bottom.slice().reverse());
  const joined = backward.replace(/^M/, 'L');
  return `${forward} ${joined} Z`;
}
