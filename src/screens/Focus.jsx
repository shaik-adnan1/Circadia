import { useEffect, useMemo, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useNavigate, useParams } from 'react-router-dom';
import gsap from 'gsap';
import { useClock } from '../app/clockContext.js';
import { playCue, unlockAudio } from '../lib/audio.js';
import { categoryColor } from '../lib/colors.js';
import { endMin } from '../lib/schedule.js';
import { clockLabel, fmtCountdown, fmtDuration } from '../lib/time.js';
import { useWakeLock } from '../hooks/useWakeLock.js';
import { useMotion } from '../motion/motionContext.js';
import {
  selectActiveBlockId,
  selectBlocks,
  selectPomodoro,
  selectSettings,
  selectTodosById,
} from '../store/selectors.js';
import { completeBlock, pauseBlock, skipBlock, startBlock } from '../store/todaySlice.js';
import { setPomodoroSetting } from '../store/settingsSlice.js';
import { toggleTodo } from '../store/todosSlice.js';

const RING = 132;
const CIRCUMFERENCE = 2 * Math.PI * RING;

/**
 * One block, one job. Everything that is not the countdown, the name and the
 * checklist has been removed on purpose.
 */
export default function Focus() {
  const { blockId } = useParams();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { nowMs } = useClock();
  const { reduced } = useMotion();

  const blocks = useSelector(selectBlocks);
  const activeId = useSelector(selectActiveBlockId);
  const todosById = useSelector(selectTodosById);
  const pomodoro = useSelector(selectPomodoro);
  const settings = useSelector(selectSettings);

  const decodedId = decodeURIComponent(blockId || '');
  const block = useMemo(() => blocks.find((b) => b.id === decodedId) || null, [blocks, decodedId]);
  const isActive = block ? activeId === block.id : false;

  const { supported: wakeSupported, held: wakeHeld } = useWakeLock(
    Boolean(block) && isActive && settings.wakeLock
  );

  const [phase, setPhase] = useState('focus');
  const [phaseEndsAt, setPhaseEndsAt] = useState(null);
  const ringRef = useRef(null);
  const rootRef = useRef(null);

  const nowIso = () => new Date(nowMs).toISOString();

  const endMs = block ? Date.parse(block.plannedEnd) : 0;
  const remaining = block ? Math.max(0, endMs - nowMs) : 0;
  const overdue = block ? nowMs > endMs : false;

  const phaseTotalMs =
    (phase === 'focus' ? pomodoro.focusMin : pomodoro.breakMin) * 60_000;
  const phaseRemaining = phaseEndsAt ? Math.max(0, phaseEndsAt - nowMs) : 0;
  const ringFraction = pomodoro.enabled
    ? phaseEndsAt
      ? Math.min(1, phaseRemaining / phaseTotalMs)
      : 1
    : block
      ? Math.min(1, Math.max(0, remaining / Math.max(1, block.durationMin * 60_000)))
      : 0;

  // Pomodoro phase turnover. Driven off the one clock, so no extra interval.
  useEffect(() => {
    if (!pomodoro.enabled || !phaseEndsAt) return;
    if (nowMs < phaseEndsAt) return;
    const next = phase === 'focus' ? 'break' : 'focus';
    const minutes = next === 'focus' ? pomodoro.focusMin : pomodoro.breakMin;
    setPhase(next);
    setPhaseEndsAt(nowMs + minutes * 60_000);
    playCue(next === 'break' ? 'alarm' : 'start');
  }, [nowMs, phaseEndsAt, phase, pomodoro.enabled, pomodoro.focusMin, pomodoro.breakMin]);

  useEffect(() => {
    if (!ringRef.current) return;
    ringRef.current.style.strokeDashoffset = String(CIRCUMFERENCE * (1 - ringFraction));
  }, [ringFraction]);

  useEffect(() => {
    if (reduced || !rootRef.current) return undefined;
    const ctx = gsap.context(() => {
      gsap.from('[data-focus-fade]', {
        opacity: 0,
        y: 14,
        duration: 0.5,
        stagger: 0.06,
        ease: 'power3.out',
      });
    }, rootRef);
    return () => ctx.revert();
  }, [reduced]);

  if (!block) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-[560px] flex-col items-center justify-center gap-4 px-5 text-center">
        <h1 className="screen-title">Block not found</h1>
        <p className="text-[14px] leading-relaxed text-slate">
          That block is not part of the current day. It may have been rebuilt at 05:30.
        </p>
        <Link to="/" className="btn">
          Back to today
        </Link>
      </div>
    );
  }

  const todos = block.todoIds.map((id) => todosById[id]).filter(Boolean);
  const color = categoryColor(block.category);
  const logged = Math.round(block.loggedMin);

  const startPomodoro = () => {
    unlockAudio();
    dispatch(setPomodoroSetting('enabled', true));
    setPhase('focus');
    setPhaseEndsAt(Date.now() + pomodoro.focusMin * 60_000);
    if (!isActive) dispatch(startBlock(block.id, nowIso()));
  };

  const stopPomodoro = () => {
    dispatch(setPomodoroSetting('enabled', false));
    setPhaseEndsAt(null);
    setPhase('focus');
  };

  return (
    <div ref={rootRef} className="mx-auto flex min-h-dvh max-w-[720px] flex-col px-5 py-6">
      <div data-focus-fade className="flex items-center justify-between gap-3">
        <button type="button" className="btn btn-sm" onClick={() => navigate('/')}>
          ← Today
        </button>
        <span className="mono text-[11px] text-slate">
          {clockLabel(block.startMin)}–{clockLabel(endMin(block))} ·{' '}
          {fmtDuration(block.durationMin)} planned
        </span>
      </div>

      <div className="flex flex-1 flex-col items-center justify-center py-8">
        <div data-focus-fade className="relative">
          <svg
            width="300"
            height="300"
            viewBox="0 0 300 300"
            role="img"
            aria-label={`${Math.round(ringFraction * 100)} percent remaining`}
          >
            <circle
              cx="150"
              cy="150"
              r={RING}
              fill="none"
              stroke="var(--ink-2)"
              strokeWidth="3"
            />
            <circle
              ref={ringRef}
              cx="150"
              cy="150"
              r={RING}
              fill="none"
              stroke={pomodoro.enabled ? (phase === 'focus' ? 'var(--teal)' : 'var(--amber)') : color}
              strokeWidth="3"
              strokeLinecap="butt"
              strokeDasharray={CIRCUMFERENCE}
              strokeDashoffset={CIRCUMFERENCE * (1 - ringFraction)}
              transform="rotate(-90 150 150)"
              style={{ transition: 'stroke-dashoffset 900ms linear' }}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="label">
              {pomodoro.enabled ? (phase === 'focus' ? 'Focus' : 'Break') : overdue ? 'Over' : 'Left'}
            </span>
            <span
              className="mono mt-1 text-[46px] font-medium leading-none tabular-nums"
              style={{ color: overdue && !pomodoro.enabled ? 'var(--rust)' : 'var(--bone)' }}
            >
              {pomodoro.enabled && phaseEndsAt
                ? fmtCountdown(phaseRemaining)
                : overdue
                  ? `+${fmtCountdown(nowMs - endMs)}`
                  : fmtCountdown(remaining)}
            </span>
            <span className="mono mt-2 text-[11px] text-slate">
              logged {fmtDuration(logged)}
            </span>
          </div>
        </div>

        <h1 data-focus-fade className="display mt-8 text-center text-[30px] sm:text-[38px]">
          {block.title}
        </h1>

        <div data-focus-fade className="mt-5 flex flex-wrap items-center justify-center gap-2">
          {isActive ? (
            <button
              type="button"
              className="btn"
              onClick={() => dispatch(pauseBlock(block.id, nowIso()))}
            >
              Pause
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                unlockAudio();
                dispatch(startBlock(block.id, nowIso()));
              }}
            >
              Start
            </button>
          )}
          <button
            type="button"
            className="btn"
            onClick={() => {
              playCue('complete');
              dispatch(completeBlock(block.id, nowIso()));
              navigate('/');
            }}
          >
            Done
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => {
              dispatch(skipBlock(block.id, nowIso()));
              navigate('/');
            }}
          >
            Skip
          </button>
          {pomodoro.enabled ? (
            <button type="button" className="btn" onClick={stopPomodoro}>
              Stop pomodoro
            </button>
          ) : (
            <button type="button" className="btn" onClick={startPomodoro}>
              Pomodoro {pomodoro.focusMin}/{pomodoro.breakMin}
            </button>
          )}
        </div>

        <p data-focus-fade className="mono mt-3 text-[10px] uppercase tracking-[0.14em] text-slate">
          {wakeSupported
            ? wakeHeld
              ? 'screen lock held'
              : isActive
                ? 'screen lock unavailable'
                : 'screen lock idle'
            : 'screen lock not supported'}
        </p>
      </div>

      {todos.length > 0 ? (
        <div data-focus-fade className="border-t border-hairline pt-4">
          <h2 className="label">Checklist</h2>
          <ul className="mt-2 space-y-1.5">
            {todos.map((todo) => (
              <li key={todo.id} className="flex items-center gap-3">
                <input
                  id={`focus-${todo.id}`}
                  type="checkbox"
                  checked={todo.done}
                  onChange={() => dispatch(toggleTodo(todo.id))}
                  className="h-4 w-4 accent-[var(--teal)]"
                />
                <label
                  htmlFor={`focus-${todo.id}`}
                  className="min-w-0 flex-1 text-[15px]"
                  style={{
                    color: todo.done ? 'var(--slate)' : 'var(--bone)',
                    textDecoration: todo.done ? 'line-through' : 'none',
                  }}
                >
                  {todo.title}
                </label>
                <span className="mono text-[11px] text-slate">{todo.estMin}m</span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p data-focus-fade className="border-t border-hairline pt-4 text-[13px] text-slate">
          No todos are assigned to this block. Add them on Today, then press &ldquo;Fit my
          todos&rdquo;.
        </p>
      )}
    </div>
  );
}
