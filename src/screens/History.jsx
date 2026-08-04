import { useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useToast } from '../app/toastContext.js';
import { hueForMinute } from '../lib/colors.js';
import { QUOTA_LABELS } from '../lib/seed.js';
import { loggedMinutesOf } from '../lib/scoring.js';
import { clockLabel, dateLabel, fmtDuration, weekdayOf } from '../lib/time.js';
import { selectLogicalDate, selectMergedHistory } from '../store/selectors.js';
import { removeDay } from '../store/historySlice.js';
import { snapshotToday } from '../store/thunks.js';

const STATUS_COLOR = {
  done: 'var(--teal)',
  partial: 'var(--amber)',
  missed: 'var(--rust)',
  skipped: 'var(--slate)',
  pending: 'var(--slate)',
  active: 'var(--teal)',
};

export default function History() {
  const dispatch = useDispatch();
  const { push } = useToast();
  const byDate = useSelector(selectMergedHistory);
  const today = useSelector(selectLogicalDate);

  const dates = useMemo(() => Object.keys(byDate).sort(), [byDate]);
  const [cursor, setCursor] = useState(() => Math.max(0, dates.length - 1));

  useEffect(() => {
    setCursor((c) => Math.min(c, Math.max(0, dates.length - 1)));
  }, [dates.length]);

  const date = dates[cursor];
  const log = date ? byDate[date] : null;

  if (!log) {
    return (
      <div className="mx-auto max-w-[900px] px-3 pb-24 pt-6 sm:px-6">
        <h1 className="screen-title">History</h1>
        <p className="mt-4 max-w-[520px] text-[14px] leading-relaxed text-slate">
          Nothing archived yet. A day is filed automatically when the clock passes 05:30, or you
          can file the current one now.
        </p>
        <button
          type="button"
          className="btn mt-4"
          onClick={() => {
            dispatch(snapshotToday());
            push({ title: 'Today filed.', tone: 'success' });
          }}
        >
          File today
        </button>
      </div>
    );
  }

  const blocks = log.blocks.filter((b) => b.layer === 'foreground');
  const background = log.blocks.find((b) => b.layer === 'background');
  const quotaEntries = Object.entries(log.quotas).filter(([, q]) => q.targetMin > 0 || q.loggedMin > 0);

  return (
    <div className="mx-auto max-w-[1000px] px-3 pb-24 pt-6 sm:px-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="screen-title">History</h1>
          <p className="mono mt-2 text-[12px] text-slate">
            {dates.length} day{dates.length === 1 ? '' : 's'} archived
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              dispatch(snapshotToday());
              push({ title: 'Today filed.', tone: 'success' });
            }}
          >
            File today
          </button>
          {date !== today ? (
            <button
              type="button"
              className="btn btn-sm btn-danger"
              onClick={() => dispatch(removeDay(date))}
            >
              Delete this day
            </button>
          ) : null}
        </div>
      </header>

      <section className="mt-6 border-t border-hairline pt-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            className="btn btn-sm"
            disabled={cursor === 0}
            onClick={() => setCursor((c) => Math.max(0, c - 1))}
            aria-label="Previous day"
          >
            ←
          </button>
          <input
            type="range"
            min="0"
            max={Math.max(0, dates.length - 1)}
            value={cursor}
            onChange={(event) => setCursor(Number(event.target.value))}
            className="h-1 flex-1 accent-[var(--amber)]"
            aria-label="Scrub through archived days"
          />
          <button
            type="button"
            className="btn btn-sm"
            disabled={cursor >= dates.length - 1}
            onClick={() => setCursor((c) => Math.min(dates.length - 1, c + 1))}
            aria-label="Next day"
          >
            →
          </button>
        </div>

        <div className="mt-5 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
          <h2 className="display text-[26px]">
            {dateLabel(date)}
            <span className="ml-3 text-[14px] font-normal text-slate">{weekdayOf(date)}</span>
            {date === today ? <span className="ml-3 text-[14px] text-amber">live</span> : null}
          </h2>
          <dl className="mono flex flex-wrap gap-x-6 gap-y-1 text-[11px]">
            <div>
              <dt className="label">Adherence</dt>
              <dd className="text-[15px] text-bone">{log.adherencePct}%</dd>
            </div>
            <div>
              <dt className="label">Logged</dt>
              <dd className="text-[15px] text-bone">{fmtDuration(loggedMinutesOf(log))}</dd>
            </div>
            <div>
              <dt className="label">Sleep</dt>
              <dd className="text-[15px] text-bone">{fmtDuration(log.sleepMin)}</dd>
            </div>
            <div>
              <dt className="label">Namaz</dt>
              <dd className="text-[15px] text-bone">{log.namazCount}/5</dd>
            </div>
          </dl>
        </div>

        {/* the day as one horizontal strip */}
        <div className="mt-4 flex h-8 w-full overflow-hidden" aria-hidden="true">
          {blocks.map((block) => (
            <div
              key={block.id}
              style={{
                flexGrow: block.durationMin,
                flexBasis: 0,
                background: hueForMinute(block.startMin + block.durationMin / 2),
                opacity:
                  block.status === 'done' ? 1 : block.status === 'missed' ? 0.2 : 0.55,
                borderRight: '1px solid var(--ink)',
              }}
              title={`${block.title} · ${block.status}`}
            />
          ))}
        </div>
        {background ? (
          <div className="mt-1 flex items-center gap-2">
            <div className="h-px flex-1 bg-violet" />
            <span className="mono text-[10px] uppercase tracking-[0.14em] text-slate">
              office window {fmtDuration(background.loggedMin)}
            </span>
          </div>
        ) : null}
      </section>

      <section className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_260px]">
        <div>
          <h3 className="label">Blocks</h3>
          <ul className="mt-2">
            {blocks.map((block) => (
              <li
                key={block.id}
                className="flex items-baseline gap-3 border-b border-hairline py-1.5"
              >
                <span className="mono w-[42px] shrink-0 text-[11px] text-slate">
                  {clockLabel(block.startMin)}
                </span>
                <span className="min-w-0 flex-1 truncate text-[13px] text-bone">
                  {block.title}
                </span>
                <span className="mono shrink-0 text-[11px] text-slate">
                  {fmtDuration(block.loggedMin)}/{fmtDuration(block.durationMin)}
                </span>
                <span
                  className="mono w-[52px] shrink-0 text-right text-[10px] uppercase tracking-[0.1em]"
                  style={{ color: STATUS_COLOR[block.status] }}
                >
                  {block.status}
                </span>
              </li>
            ))}
          </ul>
          {blocks.some((b) => b.note) ? (
            <>
              <h3 className="label mt-6">Notes</h3>
              <ul className="mt-2 space-y-2">
                {blocks
                  .filter((b) => b.note)
                  .map((block) => (
                    <li key={`note-${block.id}`}>
                      <p className="mono text-[10px] uppercase tracking-[0.12em] text-slate">
                        {block.title}
                      </p>
                      <p className="mt-0.5 whitespace-pre-wrap text-[13px] leading-snug text-bone">
                        {block.note}
                      </p>
                    </li>
                  ))}
              </ul>
            </>
          ) : null}
        </div>

        <div>
          <h3 className="label">Quotas</h3>
          <ul className="mt-2 space-y-2">
            {quotaEntries.map(([key, quota]) => {
              const pct =
                quota.targetMin > 0 ? Math.min(100, (quota.loggedMin / quota.targetMin) * 100) : 100;
              return (
                <li key={key}>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-[12px] text-bone">{QUOTA_LABELS[key] || key}</span>
                    <span className="mono text-[10px] text-slate">
                      {key === 'namaz'
                        ? `${quota.loggedMin}/${quota.targetMin || 5}`
                        : `${fmtDuration(quota.loggedMin)}/${fmtDuration(quota.targetMin)}`}
                    </span>
                  </div>
                  <div className="mt-1 h-px w-full bg-ink-3">
                    <div
                      className="h-px origin-left"
                      style={{
                        background: pct >= 100 ? 'var(--teal)' : 'var(--amber)',
                        transform: `scaleX(${pct / 100})`,
                      }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </section>
    </div>
  );
}
