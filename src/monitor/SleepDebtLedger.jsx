import { useEffect, useMemo, useRef } from 'react';
import { useSelector } from 'react-redux';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { smoothArea, smoothLine } from '../lib/svgPath.js';
import { dateLabel, fmtDuration } from '../lib/time.js';
import { useMotion } from '../motion/motionContext.js';
import { selectSleepDebt, selectSleepSeries30 } from '../store/selectors.js';

gsap.registerPlugin(ScrollTrigger);

const W = 720;
const H = 190;
const MID = H / 2;
const PAD = 12;

/**
 * Thirty days of sleep against a 6h target, as a signed ribbon. Above the line
 * is surplus, below is debt; the number on the right is the rolling seven-day
 * balance, which is the figure that actually matters.
 */
export default function SleepDebtLedger() {
  const series = useSelector(selectSleepSeries30);
  const debt = useSelector(selectSleepDebt);
  const { reduced } = useMotion();
  const rootRef = useRef(null);

  const { points, maxAbs } = useMemo(() => {
    const values = series.map((d) => d.deltaMin);
    const peak = Math.max(120, ...values.map((v) => Math.abs(v)));
    const step = series.length > 1 ? (W - PAD * 2) / (series.length - 1) : 0;
    const scaled = series.map((d, i) => {
      const y = MID - (d.deltaMin / peak) * (MID - PAD);
      return /** @type {[number, number]} */ ([PAD + i * step, y]);
    });
    return { points: scaled, maxAbs: peak };
  }, [series]);

  useEffect(() => {
    if (reduced || !rootRef.current) return undefined;
    const ctx = gsap.context(() => {
      gsap.from('[data-ledger-body]', {
        scaleY: 0.2,
        transformOrigin: `center ${MID}px`,
        opacity: 0,
        duration: 0.8,
        ease: 'power3.out',
        scrollTrigger: { trigger: rootRef.current, start: 'top 78%', once: true },
      });
    }, rootRef);
    return () => ctx.revert();
  }, [reduced]);

  const area = smoothArea(points, MID);
  const line = smoothLine(points);

  return (
    <div ref={rootRef} className="flex flex-col gap-4 lg:flex-row lg:items-center">
      <div className="min-w-0 flex-1">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="w-full"
          role="img"
          aria-label={`Sleep balance over the last 30 days. Rolling seven-day balance ${fmtDuration(
            Math.abs(debt.balanceMin)
          )} ${debt.balanceMin < 0 ? 'in debt' : 'in surplus'}.`}
        >
          <defs>
            <linearGradient id="surplus-fill" x1="0" y1={MID} x2="0" y2="0" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#2E9C88" stopOpacity="0.12" />
              <stop offset="100%" stopColor="#2E9C88" stopOpacity="0.55" />
            </linearGradient>
            <linearGradient id="debt-fill" x1="0" y1={MID} x2="0" y2={H} gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#C0533F" stopOpacity="0.12" />
              <stop offset="100%" stopColor="#C0533F" stopOpacity="0.6" />
            </linearGradient>
            <clipPath id="above-zero">
              <rect x="0" y="0" width={W} height={MID} />
            </clipPath>
            <clipPath id="below-zero">
              <rect x="0" y={MID} width={W} height={H - MID} />
            </clipPath>
            <filter id="ledger-blur" x="-10%" y="-30%" width="120%" height="160%">
              <feGaussianBlur stdDeviation="7" />
            </filter>
          </defs>

          <g data-ledger-body>
            <path d={area} fill="#C0533F" opacity="0.28" filter="url(#ledger-blur)" />
            <path d={area} fill="url(#surplus-fill)" clipPath="url(#above-zero)" />
            <path d={area} fill="url(#debt-fill)" clipPath="url(#below-zero)" />
            <path
              d={line}
              fill="none"
              stroke="var(--bone)"
              strokeOpacity="0.55"
              strokeWidth="1.2"
            />
          </g>

          <line
            x1="0"
            y1={MID}
            x2={W}
            y2={MID}
            stroke="rgba(232,227,214,0.28)"
            strokeWidth="1"
          />
          <text x={PAD} y={MID - 6} className="mono" fontSize="9" fill="var(--slate)">
            6h target
          </text>
          <text x={PAD} y={PAD + 4} className="mono" fontSize="9" fill="var(--slate)">
            +{fmtDuration(maxAbs)}
          </text>
          <text x={PAD} y={H - 4} className="mono" fontSize="9" fill="var(--slate)">
            −{fmtDuration(maxAbs)}
          </text>
        </svg>
        <div className="mono mt-1 flex justify-between text-[10px] text-slate">
          <span>{series.length > 0 ? dateLabel(series[0].date) : ''}</span>
          <span>{series.length > 0 ? dateLabel(series[series.length - 1].date) : ''}</span>
        </div>
      </div>

      <div className="shrink-0 lg:w-[180px] lg:pl-6">
        <p className="label">Rolling 7-day</p>
        <p
          className="mono mt-1 text-[34px] font-medium leading-none tabular-nums"
          style={{ color: debt.alarming ? 'var(--rust)' : 'var(--teal)' }}
        >
          {debt.balanceMin < 0 ? '−' : '+'}
          {fmtDuration(Math.abs(debt.balanceMin))}
        </p>
        <p className="mt-2 text-[12px] leading-snug text-slate">
          {debt.daysCounted} day{debt.daysCounted === 1 ? '' : 's'} recorded, averaging{' '}
          {fmtDuration(debt.averageMin)} a night.
        </p>
        <p className="mt-2 text-[12px] leading-snug text-slate">
          {debt.alarming
            ? 'Past three hours down. The 6h target is a weekly average, and this week is not making it.'
            : 'The 6h target is a weekly average. Class days give 5h 30m, non-class days 6h 30m.'}
        </p>
      </div>
    </div>
  );
}
