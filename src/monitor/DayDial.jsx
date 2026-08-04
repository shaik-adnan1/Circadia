import { useEffect, useMemo, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { hueForMinute, withAlpha } from '../lib/colors.js';
import { endMin, foreground } from '../lib/schedule.js';
import { clockLabel, fmtDuration } from '../lib/time.js';
import { useMotion } from '../motion/motionContext.js';
import { CATEGORY_LABELS } from '../models/types.js';
import { selectBlocks, selectNowMin } from '../store/selectors.js';

gsap.registerPlugin(ScrollTrigger);

const SIZE = 520;
const CX = SIZE / 2;
const CY = SIZE / 2;
const R = 186;
const LIFT = 4;

/** Arc thickness by category — heavier categories read as heavier work. */
const WEIGHT = {
  sleep: 10,
  faith: 6,
  body: 16,
  home: 6,
  transit: 5,
  teaching: 13,
  career: 15,
  meeting: 7,
  bhaijan: 14,
  project: 14,
  office: 10,
};

const TAU = Math.PI * 2;

/** 05:30 sits at 12 o'clock; minutes run clockwise from there. */
const angleOf = (min) => (min / 1440) * TAU - Math.PI / 2;

const pointOn = (min, radius) => {
  const a = angleOf(min);
  return [CX + radius * Math.cos(a), CY + radius * Math.sin(a)];
};

/**
 * @param {number} fromMin
 * @param {number} toMin
 * @param {number} radius
 * @returns {string} SVG path
 */
function arcPath(fromMin, toMin, radius) {
  const span = Math.max(0.5, toMin - fromMin);
  const [x1, y1] = pointOn(fromMin, radius);
  const [x2, y2] = pointOn(Math.min(1440, fromMin + span), radius);
  const largeArc = span > 720 ? 1 : 0;
  return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${radius} ${radius} 0 ${largeArc} 1 ${x2.toFixed(
    2
  )} ${y2.toFixed(2)}`;
}

/**
 * A 24-hour clock dial, not a pie chart. Arc *position* is the time of day, so
 * the ring is a map of the day rather than a breakdown of it. Colour follows
 * the time-of-day hue map, which is why it reads dawn → daylight → dusk →
 * night as your eye travels round.
 */
export default function DayDial() {
  const blocks = useSelector(selectBlocks);
  const nowMin = useSelector(selectNowMin);
  const { reduced } = useMotion();
  const [hovered, setHovered] = useState(null);
  const rootRef = useRef(null);
  const handRef = useRef(null);

  const segments = useMemo(
    () =>
      foreground(blocks).map((block) => {
        const from = block.startMin;
        const to = Math.min(1440, endMin(block));
        const ratio =
          block.durationMin > 0
            ? Math.min(1, block.loggedMin / block.durationMin)
            : 0;
        return {
          block,
          from,
          to,
          ratio,
          color: hueForMinute(from + (to - from) / 2),
          weight: WEIGHT[block.category] || 8,
        };
      }),
    [blocks]
  );

  const backgroundSegment = useMemo(() => {
    const bg = blocks.find((b) => b.layer === 'background');
    if (!bg) return null;
    return { from: bg.startMin, to: Math.min(1440, endMin(bg)), block: bg };
  }, [blocks]);

  // Arcs draw on clockwise from 05:30 once the dial is properly in view.
  useEffect(() => {
    if (reduced || !rootRef.current) return undefined;
    const ctx = gsap.context(() => {
      const paths = gsap.utils.toArray('[data-arc]');
      paths.forEach((path) => {
        const len = path.getTotalLength();
        gsap.set(path, { strokeDasharray: len, strokeDashoffset: len });
      });
      gsap.to(paths, {
        strokeDashoffset: 0,
        duration: 1.1,
        ease: 'power2.out',
        stagger: 0.035,
        scrollTrigger: {
          trigger: rootRef.current,
          start: 'top 60%',
          once: true,
        },
      });
    }, rootRef);
    return () => ctx.revert();
  }, [reduced, segments.length]);

  // The hand sweeps rather than jumping between ticks.
  useEffect(() => {
    if (!handRef.current) return undefined;
    const deg = (nowMin / 1440) * 360;
    if (reduced) {
      gsap.set(handRef.current, { rotation: deg, transformOrigin: `${CX}px ${CY}px` });
      return undefined;
    }
    const tween = gsap.to(handRef.current, {
      rotation: deg,
      transformOrigin: `${CX}px ${CY}px`,
      duration: 1.2,
      ease: 'none',
      overwrite: 'auto',
    });
    return () => tween.kill();
  }, [nowMin, reduced]);

  const hoveredSegment = hovered ? segments.find((s) => s.block.id === hovered) : null;

  return (
    <div ref={rootRef} className="relative mx-auto w-full max-w-[560px]">
      <svg
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        className="w-full"
        role="img"
        aria-label="Twenty-four hour dial of the day, 05:30 at the top running clockwise"
      >
        <defs>
          {segments.map((segment) => (
            <linearGradient
              key={`grad-${segment.block.id}`}
              id={`terminus-${segment.block.id}`}
              gradientUnits="userSpaceOnUse"
              x1={pointOn(segment.from, R)[0]}
              y1={pointOn(segment.from, R)[1]}
              x2={pointOn(segment.to, R)[0]}
              y2={pointOn(segment.to, R)[1]}
            >
              <stop offset="0%" stopColor={segment.color} stopOpacity="1" />
              <stop offset="70%" stopColor={segment.color} stopOpacity="0.85" />
              <stop offset="100%" stopColor={segment.color} stopOpacity="0.12" />
            </linearGradient>
          ))}
        </defs>

        {/* hour ticks */}
        <g aria-hidden="true">
          {Array.from({ length: 24 }, (_, i) => i * 60).map((min) => {
            const outer = pointOn(min, R + 22);
            const inner = pointOn(min, R + (min % 360 === 0 ? 13 : 17));
            return (
              <line
                key={min}
                x1={inner[0]}
                y1={inner[1]}
                x2={outer[0]}
                y2={outer[1]}
                stroke="rgba(232,227,214,0.18)"
                strokeWidth={min % 360 === 0 ? 1.4 : 0.8}
              />
            );
          })}
          {[30, 390, 750, 1110].map((min) => {
            const p = pointOn(min, R + 38);
            return (
              <text
                key={`label-${min}`}
                x={p[0]}
                y={p[1]}
                textAnchor="middle"
                dominantBaseline="middle"
                className="mono"
                fontSize="11"
                fill="var(--slate)"
              >
                {clockLabel(min)}
              </text>
            );
          })}
        </g>

        {/* the background office window, on its own inner ring */}
        {backgroundSegment ? (
          <path
            d={arcPath(backgroundSegment.from, backgroundSegment.to, R - 34)}
            fill="none"
            stroke="var(--violet)"
            strokeWidth="5"
            strokeOpacity="0.6"
            strokeDasharray="1 5"
            strokeLinecap="round"
          />
        ) : null}

        {/* one arc per block, at its true angular position */}
        <g>
          {segments.map((segment) => {
            const isHovered = hovered === segment.block.id;
            const radius = R + (isHovered ? LIFT : 0);
            const width = segment.weight + (isHovered ? 2 : 0);
            const { status } = segment.block;
            const full = arcPath(segment.from, segment.to, radius);

            if (status === 'missed' || status === 'skipped') {
              return (
                <path
                  key={segment.block.id}
                  data-arc
                  d={full}
                  fill="none"
                  stroke={status === 'missed' ? 'var(--rust)' : 'var(--slate)'}
                  strokeWidth={width}
                  strokeOpacity="0.5"
                  strokeDasharray="2 4"
                  onMouseEnter={() => setHovered(segment.block.id)}
                  onMouseLeave={() => setHovered(null)}
                  style={{ cursor: 'pointer' }}
                />
              );
            }

            const complete = status === 'done' || segment.ratio >= 0.999;
            const partialTo = segment.from + (segment.to - segment.from) * segment.ratio;

            return (
              <g
                key={segment.block.id}
                onMouseEnter={() => setHovered(segment.block.id)}
                onMouseLeave={() => setHovered(null)}
                style={{ cursor: 'pointer' }}
              >
                <path
                  data-arc
                  d={full}
                  fill="none"
                  stroke={segment.color}
                  strokeWidth={width}
                  strokeOpacity={complete ? 1 : 0.34}
                />
                {!complete && segment.ratio > 0.01 ? (
                  <path
                    d={arcPath(segment.from, partialTo, radius)}
                    fill="none"
                    stroke={`url(#terminus-${segment.block.id})`}
                    strokeWidth={width}
                  />
                ) : null}
              </g>
            );
          })}
        </g>

        {/* the hand */}
        <g ref={handRef}>
          <line
            x1={CX}
            y1={CY}
            x2={CX}
            y2={CY - (R + 26)}
            stroke="var(--amber)"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
          <circle cx={CX} cy={CY - (R + 26)} r="3" fill="var(--amber)" />
        </g>
        <circle cx={CX} cy={CY} r="3" fill="var(--slate)" />
      </svg>

      <div
        className="pointer-events-none absolute left-1/2 top-1/2 w-[220px] -translate-x-1/2 translate-y-2 text-center"
        aria-live="polite"
      >
        {hoveredSegment ? (
          <div className="mono">
            <p className="text-[13px] leading-tight text-bone">{hoveredSegment.block.title}</p>
            <p className="mt-1 text-[11px] text-slate">
              {clockLabel(hoveredSegment.from)}–{clockLabel(hoveredSegment.to)} ·{' '}
              {CATEGORY_LABELS[hoveredSegment.block.category]}
            </p>
            <p className="mt-1.5 text-[11px]">
              <span className="text-slate">planned </span>
              <span className="text-bone">{fmtDuration(hoveredSegment.block.durationMin)}</span>
              <span className="text-slate"> · actual </span>
              <span
                style={{
                  color:
                    hoveredSegment.block.loggedMin >= hoveredSegment.block.durationMin
                      ? 'var(--teal)'
                      : 'var(--amber)',
                }}
              >
                {fmtDuration(hoveredSegment.block.loggedMin)}
              </span>
            </p>
          </div>
        ) : (
          <p
            className="mono text-[10px] uppercase tracking-[0.16em]"
            style={{ color: withAlpha('#6B7189', 0.75) }}
          >
            hover an arc
          </p>
        )}
      </div>
    </div>
  );
}
