import { useEffect, useMemo, useRef } from 'react';
import { useSelector } from 'react-redux';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ribbonPath } from '../lib/svgPath.js';
import { dateLabel, fmtDuration } from '../lib/time.js';
import { useMotion } from '../motion/motionContext.js';
import { selectLoadBraid } from '../store/selectors.js';

gsap.registerPlugin(ScrollTrigger);

const W = 720;
const H = 230;
const PAD_X = 16;
const CENTER = H / 2;
const AMPLITUDE = 42;
const MAX_HALF = 26;

const BANDS = [
  { key: 'career', label: 'Career', color: '#E8E3D6', note: 'leetcode + prep + applications' },
  { key: 'work', label: 'Work', color: '#4A3A7A', note: 'office + bhaijan' },
  { key: 'self', label: 'Self', color: '#2E9C88', note: 'gym + project + teaching' },
];

/**
 * Fourteen days of balance. Three bands weave over and under each other; each
 * one's thickness is the hours that went into it. A single stacked chart can
 * show totals, but only this shows one band eating the others.
 */
export default function LoadBraid() {
  const series = useSelector(selectLoadBraid);
  const { reduced } = useMotion();
  const rootRef = useRef(null);

  const { ribbons, step, totals } = useMemo(() => {
    const count = series.length;
    const stepX = count > 1 ? (W - PAD_X * 2) / (count - 1) : 0;
    const peak = Math.max(
      60,
      ...series.flatMap((day) => [day.career, day.work, day.self])
    );

    const built = BANDS.map((band, bandIndex) => {
      const phase = (bandIndex * Math.PI * 2) / 3;
      const top = [];
      const bottom = [];
      series.forEach((day, i) => {
        const x = PAD_X + i * stepX;
        const centre = CENTER + Math.sin(phase + (i / Math.max(1, count - 1)) * Math.PI * 3) * AMPLITUDE;
        const half = Math.max(1.5, (day[band.key] / peak) * MAX_HALF);
        top.push([x, centre - half]);
        bottom.push([x, centre + half]);
      });
      return { ...band, d: ribbonPath(top, bottom) };
    });

    const sums = BANDS.reduce((acc, band) => {
      acc[band.key] = series.reduce((sum, day) => sum + day[band.key], 0);
      return acc;
    }, {});

    return { ribbons: built, step: stepX, totals: sums };
  }, [series]);

  useEffect(() => {
    if (reduced || !rootRef.current) return undefined;
    const ctx = gsap.context(() => {
      gsap.from('[data-braid-band]', {
        scaleY: 0.15,
        opacity: 0,
        transformOrigin: `center ${CENTER}px`,
        duration: 0.9,
        stagger: 0.12,
        ease: 'power3.out',
        scrollTrigger: { trigger: rootRef.current, start: 'top 80%', once: true },
      });
    }, rootRef);
    return () => ctx.revert();
  }, [reduced]);

  const segmentCount = Math.max(0, series.length - 1);

  return (
    <div ref={rootRef}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full"
        role="img"
        aria-label="Career, work and self hours over the last fourteen days, as three interwoven bands."
      >
        <defs>
          {Array.from({ length: segmentCount }, (_, i) => (
            <clipPath key={i} id={`weave-${i}`}>
              <rect
                x={PAD_X + i * step}
                y="0"
                width={step + 0.5}
                height={H}
              />
            </clipPath>
          ))}
        </defs>

        {/* base order */}
        {ribbons.map((band) => (
          <path
            key={band.key}
            data-braid-band
            d={band.d}
            fill={band.color}
            fillOpacity="0.72"
            stroke={band.color}
            strokeOpacity="0.9"
            strokeWidth="0.6"
          />
        ))}

        {/* the weave: in each segment one band is redrawn on top */}
        {Array.from({ length: segmentCount }, (_, i) => {
          const band = ribbons[i % ribbons.length];
          if (!band) return null;
          return (
            <g key={`over-${i}`} clipPath={`url(#weave-${i})`}>
              <path
                d={band.d}
                fill={band.color}
                fillOpacity="0.95"
                stroke="var(--ink)"
                strokeOpacity="0.6"
                strokeWidth="1.4"
              />
            </g>
          );
        })}
      </svg>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <ul className="flex flex-wrap gap-x-5 gap-y-1">
          {BANDS.map((band) => (
            <li key={band.key} className="flex items-baseline gap-2">
              <span
                aria-hidden="true"
                className="inline-block h-2 w-4 translate-y-[-1px]"
                style={{ background: band.color }}
              />
              <span className="text-[12px] text-bone">{band.label}</span>
              <span className="mono text-[11px] text-slate">{fmtDuration(totals[band.key])}</span>
              <span className="hidden text-[11px] text-slate sm:inline">{band.note}</span>
            </li>
          ))}
        </ul>
        <p className="mono text-[10px] text-slate">
          {series.length > 0
            ? `${dateLabel(series[0].date)} → ${dateLabel(series[series.length - 1].date)}`
            : ''}
        </p>
      </div>

      <div className="mt-1">
        {totals.career + totals.work + totals.self === 0 ? (
          <p className="text-[12px] leading-snug text-slate">
            Nothing logged in the last fourteen days, so the bands are at their minimum width.
            Start blocks on the Today screen and they will thicken.
          </p>
        ) : null}
      </div>
    </div>
  );
}
