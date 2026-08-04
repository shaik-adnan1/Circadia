import { useDispatch, useSelector } from 'react-redux';
import { fmtDuration } from '../lib/time.js';
import { PRAYERS } from '../models/types.js';
import { selectNamaz, selectQuotaRows, selectSleepDebt } from '../store/selectors.js';
import { toggleNamaz } from '../store/todaySlice.js';

/**
 * Quota progress as thin meters, not cards. Each is a hairline that fills; the
 * target sits under it in mono so the number and the bar agree.
 */
export default function QuotaStrip() {
  const dispatch = useDispatch();
  const rows = useSelector(selectQuotaRows);
  const namaz = useSelector(selectNamaz);
  const sleepDebt = useSelector(selectSleepDebt);

  const visible = rows.filter((row) => row.applies && !row.isCount);

  return (
    <section aria-label="Quotas" className="border-t border-hairline pt-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="label">Quotas</h2>
        <span
          className="mono text-[11px]"
          title="Rolling 7-day sleep balance against a 6h/day target"
        >
          sleep debt{' '}
          <span style={{ color: sleepDebt.alarming ? 'var(--rust)' : 'var(--teal)' }}>
            {sleepDebt.balanceMin >= 0 ? '+' : '−'}
            {fmtDuration(Math.abs(sleepDebt.balanceMin))}
          </span>
        </span>
      </div>

      <ul className="mt-2 grid grid-cols-2 gap-x-5 gap-y-2.5 sm:grid-cols-3 lg:grid-cols-4">
        {visible.map((row) => {
          const over = row.loggedMin >= row.targetMin && row.targetMin > 0;
          const impossible = row.loggedMin + row.remainingMin < row.targetMin;
          const color = over ? 'var(--teal)' : impossible ? 'var(--rust)' : 'var(--amber)';
          return (
            <li key={row.key}>
              <div className="flex items-baseline justify-between gap-2">
                <span className="truncate text-[12px] text-bone">{row.label}</span>
                <span className="mono shrink-0 text-[10px] text-slate">
                  {fmtDuration(row.loggedMin)}/{fmtDuration(row.targetMin)}
                </span>
              </div>
              <div className="mt-1 h-px w-full bg-ink-3">
                <div
                  className="h-px origin-left transition-transform duration-500 ease-instrument"
                  style={{ background: color, transform: `scaleX(${row.pct / 100})` }}
                />
              </div>
            </li>
          );
        })}
      </ul>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className="label">Namaz</span>
        {PRAYERS.map((prayer) => {
          const done = Boolean(namaz[prayer]);
          return (
            <button
              key={prayer}
              type="button"
              onClick={() => dispatch(toggleNamaz(prayer))}
              className="chip transition-colors"
              style={{
                color: done ? 'var(--ink)' : 'var(--slate)',
                background: done ? 'var(--amber)' : 'transparent',
                borderColor: done ? 'var(--amber)' : 'var(--hairline-strong)',
              }}
              aria-pressed={done}
            >
              {prayer}
            </button>
          );
        })}
      </div>
    </section>
  );
}
