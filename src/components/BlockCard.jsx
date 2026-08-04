import { useEffect, useRef } from 'react';
import PropTypes from 'prop-types';
import { useDispatch } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import gsap from 'gsap';
import { playCue, unlockAudio } from '../lib/audio.js';
import { categoryColor } from '../lib/colors.js';
import { endMin } from '../lib/schedule.js';
import { clockLabel, fmtDuration, timeLabel } from '../lib/time.js';
import { useMotion } from '../motion/motionContext.js';
import { CATEGORY_LABELS } from '../models/types.js';
import {
  completeBlock,
  detachTodo,
  pauseBlock,
  setBlockNote,
  skipBlock,
  startBlock,
} from '../store/todaySlice.js';
import { toggleTodo } from '../store/todosSlice.js';

const STAMP = {
  done: { label: 'done', color: 'var(--teal)' },
  partial: { label: 'partial', color: 'var(--amber)' },
  missed: { label: 'missed', color: 'var(--rust)' },
  skipped: { label: 'skipped', color: 'var(--slate)' },
  active: { label: 'running', color: 'var(--teal)' },
  pending: null,
};

/**
 * One block on the timeline. Collapsed it is a name, a span and an outcome.
 * Expanded it carries its todos, a note, and what actually happened versus
 * what was planned.
 */
export default function BlockCard({
  block,
  top,
  height,
  isPast = false,
  isNow = false,
  isActive = false,
  layered = false,
  expanded = false,
  onToggle,
  onMeasure,
  todos = [],
}) {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { reduced } = useMotion();
  const cardRef = useRef(null);
  const contentRef = useRef(null);
  const statusRef = useRef(block.status);

  // Report how tall this card actually is once expanded, so the timeline can
  // push the blocks below it down. `contentRef` wraps only the content — it
  // carries no min-height of its own, so measuring it cannot feed back into
  // the height the layout then hands back.
  useEffect(() => {
    const el = contentRef.current;
    if (!expanded || !el || !onMeasure) return undefined;
    const report = () => onMeasure(block.id, el.getBoundingClientRect().height);
    report();
    const observer = new ResizeObserver(report);
    observer.observe(el);
    return () => observer.disconnect();
  }, [expanded, block.id, onMeasure]);

  const stamp = STAMP[block.status];
  const color = categoryColor(block.category);
  const nowIso = () => new Date().toISOString();

  // Completing a block plays a short flare: the rule pulses teal, the card
  // settles 2px. Nothing longer than 400ms.
  useEffect(() => {
    const previous = statusRef.current;
    statusRef.current = block.status;
    if (previous === block.status) return;
    if (block.status !== 'done' || reduced || !cardRef.current) return;
    const ctx = gsap.context(() => {
      const rule = cardRef.current.querySelector('[data-rule]');
      const timeline = gsap.timeline();
      if (rule) {
        timeline.fromTo(
          rule,
          { backgroundColor: 'var(--teal)', scaleX: 3 },
          { scaleX: 1, duration: 0.32, ease: 'power2.out' },
          0
        );
      }
      timeline.fromTo(cardRef.current, { y: -2 }, { y: 0, duration: 0.36, ease: 'power2.out' }, 0);
    }, cardRef);
    return () => ctx.revert();
  }, [block.status, reduced]);

  const plannedMin = block.durationMin;
  const actualMin = Math.round(block.loggedMin);

  return (
    <article
      ref={cardRef}
      data-block-card
      data-block-id={block.id}
      className="absolute left-0 right-0"
      style={{ top: `${top}px`, minHeight: `${height}px`, zIndex: expanded ? 10 : undefined }}
    >
      {/*
        The surface sits on the article itself, not on a child: a percentage
        height inside a min-height box resolves to auto, so a 2h30 block would
        paint as a 46px stub.
      */}
      <div
        className="relative flex min-h-full flex-col bg-ink-2/60 transition-colors duration-150"
        style={{
          minHeight: `${height}px`,
          opacity: isPast && !expanded ? 0.5 : 1,
          filter: isPast && !expanded ? 'saturate(0.45)' : 'none',
          boxShadow: isNow
            ? `inset 2px 0 0 0 ${color}, inset 0 0 0 1px rgba(232,227,214,0.14)`
            : `inset 2px 0 0 0 ${color}`,
          background: isActive ? 'rgba(46,156,136,0.07)' : undefined,
        }}
      >
        <span
          data-rule
          aria-hidden="true"
          className="absolute inset-y-0 left-0 w-[2px] origin-left"
          style={{ background: color }}
        />

        {layered ? (
          <span
            aria-hidden="true"
            className="absolute inset-y-0 right-0 w-[3px]"
            style={{
              background:
                'repeating-linear-gradient(180deg, var(--violet) 0 3px, transparent 3px 7px)',
              opacity: 0.7,
            }}
            title="Inside the office-work window"
          />
        ) : null}

        <div ref={contentRef}>
          <button
            type="button"
            onClick={onToggle}
            aria-expanded={expanded}
            className="flex w-full items-start gap-3 px-3 py-2 text-left sm:px-4"
          >
            <span className="mono w-[42px] shrink-0 pt-[3px] text-[11px] leading-none text-slate">
              {clockLabel(block.startMin)}
            </span>

            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <span className="truncate text-[14px] font-medium leading-tight text-bone">
                  {block.title}
                </span>
                {block.locked ? (
                  <span className="mono text-[10px] uppercase tracking-[0.12em] text-slate">
                    locked
                  </span>
                ) : null}
              </span>
              <span className="mono mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-slate">
                <span>{fmtDuration(plannedMin)}</span>
                <span aria-hidden="true">·</span>
                <span>{CATEGORY_LABELS[block.category]}</span>
                {actualMin > 0 ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <span style={{ color: 'var(--bone)' }}>logged {fmtDuration(actualMin)}</span>
                  </>
                ) : null}
                {todos.length > 0 ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>
                      {todos.filter((t) => t.done).length}/{todos.length} todos
                    </span>
                  </>
                ) : null}
              </span>
            </span>

            {stamp ? (
              <span
                className="mono shrink-0 text-[10px] uppercase tracking-[0.14em]"
                style={{ color: stamp.color }}
              >
                {stamp.label}
              </span>
            ) : null}
          </button>

          {expanded ? (
            <div className="border-t border-hairline px-3 pb-3 pt-2.5 sm:px-4">
              <dl className="mono grid grid-cols-2 gap-x-4 gap-y-1 text-[11px] sm:grid-cols-4">
                <div>
                  <dt className="label">Planned</dt>
                  <dd className="text-bone">
                    {clockLabel(block.startMin)}–{clockLabel(endMin(block))}
                  </dd>
                </div>
                <div>
                  <dt className="label">Actual</dt>
                  <dd className="text-bone">
                    {block.actualStart
                      ? `${timeLabel(block.actualStart)}${
                          block.actualEnd ? `–${timeLabel(block.actualEnd)}` : '–…'
                        }`
                      : 'not started'}
                  </dd>
                </div>
                <div>
                  <dt className="label">Logged</dt>
                  <dd style={{ color: actualMin >= plannedMin ? 'var(--teal)' : 'var(--bone)' }}>
                    {fmtDuration(actualMin)} of {fmtDuration(plannedMin)}
                  </dd>
                </div>
                <div>
                  <dt className="label">Quota</dt>
                  <dd className="text-bone">{block.quotaKey || '—'}</dd>
                </div>
              </dl>

              {todos.length > 0 ? (
                <ul className="mt-3 space-y-1">
                  {todos.map((todo) => (
                    <li key={todo.id} className="flex items-center gap-2">
                      <input
                        id={`todo-${block.id}-${todo.id}`}
                        type="checkbox"
                        checked={todo.done}
                        onChange={() => dispatch(toggleTodo(todo.id))}
                        className="h-3.5 w-3.5 accent-[var(--teal)]"
                      />
                      <label
                        htmlFor={`todo-${block.id}-${todo.id}`}
                        className="min-w-0 flex-1 truncate text-[13px]"
                        style={{
                          color: todo.done ? 'var(--slate)' : 'var(--bone)',
                          textDecoration: todo.done ? 'line-through' : 'none',
                        }}
                      >
                        {todo.title}
                      </label>
                      <span className="mono text-[10px] text-slate">{todo.estMin}m</span>
                      <button
                        type="button"
                        className="mono px-1 text-[11px] text-slate hover:text-bone"
                        onClick={() => dispatch(detachTodo(todo.id))}
                        aria-label={`Unassign ${todo.title}`}
                      >
                        ×
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}

              <label className="label mt-3 block" htmlFor={`note-${block.id}`}>
                Note
              </label>
              <textarea
                id={`note-${block.id}`}
                rows={2}
                value={block.note}
                placeholder="What happened."
                onChange={(event) => dispatch(setBlockNote(block.id, event.target.value))}
                className="field mt-1 h-auto resize-y py-1.5 leading-snug placeholder:text-slate/60"
              />

              <div className="mt-3 flex flex-wrap gap-1.5">
                {isActive ? (
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => dispatch(pauseBlock(block.id, nowIso()))}
                  >
                    Pause
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn-sm"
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
                  className="btn btn-sm"
                  onClick={() => {
                    playCue('complete');
                    dispatch(completeBlock(block.id, nowIso()));
                  }}
                >
                  Done
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => dispatch(skipBlock(block.id, nowIso()))}
                >
                  Skip
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => navigate(`/focus/${encodeURIComponent(block.id)}`)}
                >
                  Focus
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </article>
  );
}

BlockCard.propTypes = {
  block: PropTypes.object.isRequired,
  top: PropTypes.number.isRequired,
  height: PropTypes.number.isRequired,
  isPast: PropTypes.bool,
  isNow: PropTypes.bool,
  isActive: PropTypes.bool,
  layered: PropTypes.bool,
  expanded: PropTypes.bool,
  onToggle: PropTypes.func.isRequired,
  onMeasure: PropTypes.func,
  todos: PropTypes.array,
};
