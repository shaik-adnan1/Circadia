import { useEffect, useMemo, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { mixHex } from '../lib/colors.js';
import { dateLabel } from '../lib/time.js';
import { useMotion } from '../motion/motionContext.js';
import { WEEKDAYS } from '../models/types.js';
import { selectConsistencyField } from '../store/selectors.js';

gsap.registerPlugin(ScrollTrigger);

const CELL_W = 10;
const CELL_H = 20;
const GAP_X = 2;
const ROW_GAP = 3;
const LABEL_W = 26;

/**
 * A year of days, two variables at once: bar height is hours logged, bar
 * colour is how much of the plan you actually kept. A flat saturated field is
 * a good year; tall pale bars mean long days spent off-plan.
 */
export default function ConsistencyField() {
  const { columns, maxHours } = useSelector(selectConsistencyField);
  const { reduced } = useMotion();
  const rootRef = useRef(null);
  const [hovered, setHovered] = useState(null);

  const width = LABEL_W + columns.length * (CELL_W + GAP_X);
  const height = 7 * (CELL_H + ROW_GAP);

  // `maxHours` falls back to 1 so the scale never divides by zero — which
  // would otherwise print "peak 1.0h" on a day when nothing has been logged.
  const recorded = useMemo(
    () => columns.flat().filter((cell) => cell && cell.hours > 0).length,
    [columns]
  );

  const bars = useMemo(() => {
    const out = [];
    columns.forEach((column, colIndex) => {
      column.forEach((cell, rowIndex) => {
        if (!cell) return;
        const barHeight = Math.max(
          cell.hasData ? 1.5 : 0,
          (cell.hours / maxHours) * (CELL_H - 2)
        );
        out.push({
          key: cell.date,
          cell,
          x: LABEL_W + colIndex * (CELL_W + GAP_X),
          y: rowIndex * (CELL_H + ROW_GAP) + (CELL_H - barHeight),
          h: barHeight,
          baseY: rowIndex * (CELL_H + ROW_GAP) + CELL_H,
          fill: mixHex('#3A4058', '#2E9C88', Math.min(1, cell.ratio)),
        });
      });
    });
    return out;
  }, [columns, maxHours]);

  useEffect(() => {
    if (reduced || !rootRef.current) return undefined;
    const ctx = gsap.context(() => {
      const rects = gsap.utils.toArray('[data-field-bar]');
      gsap.set(rects, { scaleY: 0, transformOrigin: 'center bottom' });
      gsap.to(rects, {
        scaleY: 1,
        duration: 0.5,
        ease: 'power2.out',
        stagger: { each: 0.0025, from: 'start' },
        scrollTrigger: { trigger: rootRef.current, start: 'top 82%', once: true },
      });
    }, rootRef);
    return () => ctx.revert();
  }, [reduced, bars.length]);

  return (
    <div ref={rootRef}>
      <div className="overflow-x-auto pb-1">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          width={width}
          height={height}
          className="max-w-none"
          role="img"
          aria-label="A year of days. Bar height is hours logged, colour is how closely the plan was kept."
        >
          {WEEKDAYS.map((day, index) => (
            <text
              key={day}
              x="0"
              y={index * (CELL_H + ROW_GAP) + CELL_H - 5}
              className="mono"
              fontSize="8"
              fill="var(--slate)"
            >
              {index % 2 === 0 ? day : ''}
            </text>
          ))}

          {/* the shared baseline every bar grows from */}
          {Array.from({ length: 7 }, (_, row) => (
            <line
              key={`base-${row}`}
              x1={LABEL_W}
              y1={row * (CELL_H + ROW_GAP) + CELL_H + 0.5}
              x2={width}
              y2={row * (CELL_H + ROW_GAP) + CELL_H + 0.5}
              stroke="rgba(232,227,214,0.06)"
              strokeWidth="1"
            />
          ))}

          {bars.map((bar) => (
            <rect
              key={bar.key}
              data-field-bar
              x={bar.x}
              y={bar.y}
              width={CELL_W}
              height={bar.h}
              fill={bar.fill}
              opacity={bar.cell.hasData ? 1 : 0.25}
              onMouseEnter={() => setHovered(bar.cell)}
              onMouseLeave={() => setHovered(null)}
              style={{ cursor: 'pointer' }}
            />
          ))}
        </svg>
      </div>

      <p className="mono mt-2 h-4 text-[11px] text-slate" aria-live="polite">
        {hovered
          ? `${dateLabel(hovered.date)} · ${hovered.hours.toFixed(1)}h logged · ${Math.round(
              hovered.ratio * 100
            )}% of plan kept`
          : recorded === 0
            ? 'Nothing logged yet. A column appears for each week once days start being archived.'
            : `52 weeks · ${recorded} day${recorded === 1 ? '' : 's'} recorded · peak ${maxHours.toFixed(
                1
              )}h in a day`}
      </p>
    </div>
  );
}
