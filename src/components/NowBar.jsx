import { useEffect, useRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import gsap from 'gsap';
import { useClock } from '../app/clockContext.js';
import { playCue, unlockAudio } from '../lib/audio.js';
import { categoryColor } from '../lib/colors.js';
import { endMin } from '../lib/schedule.js';
import { clockLabel, fmtCountdown, fmtDuration } from '../lib/time.js';
import { useMotion } from '../motion/motionContext.js';
import {
  selectActiveBlock,
  selectBackgroundBlock,
  selectBackgroundWindow,
  selectCurrentBlock,
  selectNextBlock,
} from '../store/selectors.js';
import {
  completeBlock,
  extendBlock,
  pauseBlock,
  setBackgroundPaused,
  skipBlock,
  startBlock,
} from '../store/todaySlice.js';

/**
 * Fixed to the top of the viewport, on every screen. It answers three
 * questions without being asked: what now, how long left, what next.
 */
export default function NowBar() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { nowMs } = useClock();
  const { reduced } = useMotion();

  const current = useSelector(selectCurrentBlock);
  const active = useSelector(selectActiveBlock);
  const next = useSelector(selectNextBlock);
  const backgroundBlock = useSelector(selectBackgroundBlock);
  const backgroundWindow = useSelector(selectBackgroundWindow);

  const barRef = useRef(null);
  const meterRef = useRef(null);

  const block = active || current;
  const nowIso = () => new Date(nowMs).toISOString();

  useEffect(() => {
    if (reduced || !barRef.current) return undefined;
    const ctx = gsap.context(() => {
      gsap.from(barRef.current, {
        yPercent: -100,
        duration: 0.55,
        ease: 'power3.out',
      });
    }, barRef);
    return () => ctx.revert();
  }, [reduced]);

  // The bar's height changes with the viewport and with how much of it wraps.
  // Everything else that sticks below it reads this, so it is measured rather
  // than guessed — a guessed value slides the breach banner under the bar.
  useEffect(() => {
    const el = barRef.current;
    if (!el) return undefined;
    const apply = () => {
      const h = Math.round(el.getBoundingClientRect().height);
      if (h > 0) document.documentElement.style.setProperty('--nowbar-h', `${h}px`);
    };
    apply();
    const observer = new ResizeObserver(apply);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // The meter drains left to right: the remaining span stays pinned to the
  // right edge and its left edge walks across. Transform only, never width.
  const startMs = block ? Date.parse(block.plannedStart) : 0;
  const endMs = block ? Date.parse(block.plannedEnd) : 0;
  const span = Math.max(1, endMs - startMs);
  const remaining = block ? Math.max(0, endMs - nowMs) : 0;
  const fraction = block ? Math.min(1, Math.max(0, remaining / span)) : 0;

  useEffect(() => {
    if (!meterRef.current) return;
    meterRef.current.style.transform = `scaleX(${fraction})`;
  }, [fraction]);

  const overdue = block && nowMs > endMs;
  const nextStartMs = next ? Date.parse(next.plannedStart) : 0;

  const backgroundMin = backgroundWindow.loggedMin;
  const backgroundActive = Boolean(backgroundBlock);
  const backgroundFraction = backgroundBlock
    ? Math.min(
        1,
        Math.max(0, backgroundMin / Math.max(1, backgroundBlock.durationMin))
      )
    : 0;

  const act = (fn, cue) => {
    unlockAudio();
    if (cue) playCue(cue);
    fn();
  };

  return (
    <header
      ref={barRef}
      data-sticky-chrome
      className="sticky top-0 z-40 border-b border-hairline bg-ink/95 backdrop-blur-md"
      style={{ minHeight: 'var(--nowbar-h)' }}
    >
      <div className="mx-auto flex max-w-[1400px] flex-col gap-2 px-3 py-2.5 sm:px-5 sm:py-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <button
            type="button"
            onClick={() => block && navigate(`/focus/${encodeURIComponent(block.id)}`)}
            disabled={!block}
            className="group flex min-w-0 flex-1 items-center gap-2.5 rounded text-left disabled:cursor-default"
            title={block ? 'Open focus screen' : undefined}
          >
            <span
              aria-hidden="true"
              className="h-7 w-[2px] shrink-0"
              style={{ background: block ? categoryColor(block.category) : 'var(--slate)' }}
            />
            <span className="min-w-0">
              <span className="label block">
                {active ? 'Running' : current ? 'Now' : 'Between blocks'}
              </span>
              <span className="block truncate text-[15px] font-medium leading-tight text-bone group-hover:underline sm:text-[17px]">
                {block ? block.title : 'Nothing scheduled'}
              </span>
            </span>
          </button>

          <div className="flex shrink-0 items-baseline gap-2">
            <span
              className="mono text-[24px] font-medium leading-none tabular-nums sm:text-[30px]"
              style={{ color: overdue ? 'var(--rust)' : 'var(--bone)' }}
              aria-label="Time remaining in this block"
            >
              {block ? (overdue ? `+${fmtCountdown(nowMs - endMs)}` : fmtCountdown(remaining)) : '—'}
            </span>
            {block ? (
              <span className="mono text-[11px] text-slate">
                {clockLabel(block.startMin)}–{clockLabel(endMin(block))}
              </span>
            ) : null}
          </div>
        </div>

        <div className="h-[3px] w-full overflow-hidden bg-ink-2">
          <div
            ref={meterRef}
            className="h-full origin-right"
            style={{
              background: block ? categoryColor(block.category) : 'transparent',
              transform: `scaleX(${fraction})`,
              willChange: 'transform',
            }}
          />
        </div>

        {backgroundActive ? (
          <div className="flex items-center gap-2">
            <div
              className="h-px flex-1 bg-ink-3"
              title="Office work runs 18:00 to 02:00 underneath everything else. It accrues whenever no foreground block is running."
            >
              <div
                className="h-px origin-left"
                style={{
                  background: 'var(--violet)',
                  transform: `scaleX(${backgroundFraction})`,
                }}
              />
            </div>
            <button
              type="button"
              onClick={() =>
                dispatch(setBackgroundPaused(!backgroundWindow.paused, nowIso()))
              }
              className="mono shrink-0 rounded text-[10px] uppercase tracking-[0.14em] transition-colors hover:text-bone"
              style={{ color: backgroundWindow.paused ? 'var(--amber)' : 'var(--slate)' }}
              aria-pressed={backgroundWindow.paused}
              title={
                backgroundWindow.paused
                  ? 'Resume logging office work in the gaps'
                  : 'Stop logging office work in the gaps'
              }
            >
              office {fmtDuration(backgroundMin)}
              {backgroundWindow.paused ? ' · paused' : active ? ' · held' : ' · running'}
            </button>
          </div>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <p className="mono min-w-0 truncate text-[11px] text-slate">
            {next ? (
              <>
                Next {next.title} · {clockLabel(next.startMin)} · in{' '}
                {fmtCountdown(Math.max(0, nextStartMs - nowMs))}
              </>
            ) : (
              'Nothing after this. The day is done at 05:30.'
            )}
          </p>

          <div className="flex shrink-0 flex-wrap items-center gap-1.5">
            {active ? (
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => act(() => dispatch(pauseBlock(active.id, nowIso())))}
              >
                Pause
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-sm btn-primary"
                disabled={!block}
                onClick={() => act(() => dispatch(startBlock(block.id, nowIso())))}
              >
                Start
              </button>
            )}
            <button
              type="button"
              className="btn btn-sm"
              disabled={!block}
              onClick={() =>
                act(() => dispatch(completeBlock(block.id, nowIso())), 'complete')
              }
            >
              Done
            </button>
            <button
              type="button"
              className="btn btn-sm"
              disabled={!block}
              onClick={() => act(() => dispatch(skipBlock(block.id, nowIso())))}
            >
              Skip
            </button>
            <button
              type="button"
              className="btn btn-sm"
              disabled={!block}
              onClick={() => act(() => dispatch(extendBlock(block.id, 15)))}
              title="Extend this block and push what follows"
            >
              +15 min
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
