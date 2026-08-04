import { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useToast } from '../app/toastContext.js';
import { fmtDuration } from '../lib/time.js';
import { selectBreaches, selectClassDayShortfall, selectQuotaRows } from '../store/selectors.js';
import { rebalanceClassDays } from '../store/scheduleSlice.js';
import { rebalanceToday } from '../store/todaySlice.js';
import { rebuildToday } from '../store/thunks.js';

/**
 * Pinned under the Now Bar when a `must` quota has become arithmetically
 * impossible. It states the deficit and offers the only useful response.
 */
export default function BreachBanner() {
  const dispatch = useDispatch();
  const { push } = useToast();
  const breaches = useSelector(selectBreaches);
  const shortfall = useSelector(selectClassDayShortfall);
  const rows = useSelector(selectQuotaRows);
  const [open, setOpen] = useState(false);

  if (breaches.length === 0 && !shortfall) return null;

  const applyToday = () => {
    dispatch(rebalanceToday());
    setOpen(false);
    push({
      title: 'Swapped today only.',
      body: "The 13:30 applications hour is now interview prep. Tomorrow is unchanged.",
      tone: 'success',
    });
  };

  const applyAlways = () => {
    dispatch(rebalanceClassDays());
    dispatch(rebuildToday());
    setOpen(false);
    push({
      title: 'Class days rebalanced.',
      body: 'Applications now runs on non-class days only. Change it back in Plan.',
      tone: 'success',
    });
  };

  const worst = breaches[0];
  const prep = rows.find((r) => r.key === 'interviewPrep');

  return (
    <div data-sticky-chrome className="sticky top-[var(--nowbar-h)] z-30">
      {breaches.length > 0 ? (
        <div
          role="alert"
          className="w-full border-b border-[rgba(192,83,63,0.4)] bg-[rgba(192,83,63,0.14)]"
        >
          <div className="mx-auto flex max-w-[1400px] flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2 sm:px-5">
            <p className="min-w-0 flex-1 text-[13px] leading-snug text-bone">
              <span className="mono mr-2 text-rust">BREACH</span>
              {worst.message}
              {breaches.length > 1 ? (
                <span className="text-slate"> +{breaches.length - 1} more.</span>
              ) : null}
            </p>
            <button type="button" className="btn btn-sm" onClick={() => setOpen((v) => !v)}>
              Rebalance
            </button>
          </div>
        </div>
      ) : null}

      {shortfall ? (
        <div className="w-full border-b border-hairline bg-ink-2">
          <div className="mx-auto flex max-w-[1400px] flex-wrap items-center gap-x-3 gap-y-2 px-3 py-1.5 sm:px-5">
            <span className="chip" style={{ color: 'var(--amber)', borderColor: 'var(--amber)' }}>
              {shortfall.message}
            </span>
            <span className="text-[12px] text-slate">
              Sana&apos;s class holds the 23:30 slot. Only 1h of prep fits today.
            </span>
            <button
              type="button"
              className="btn btn-sm ml-auto"
              onClick={() => setOpen((v) => !v)}
            >
              Rebalance
            </button>
          </div>
        </div>
      ) : null}

      {open ? (
        <div className="w-full border-b border-hairline bg-ink-2">
          <div className="mx-auto max-w-[1400px] px-3 py-3 sm:px-5">
            <p className="label">Proposal</p>
            <p className="mt-1 text-[13px] leading-relaxed text-bone">
              Move the 13:30 job applications hour into interview prep on class days. Prep goes
              from {prep ? fmtDuration(prep.plannedMin) : '1h'} to{' '}
              {prep ? fmtDuration(prep.plannedMin + 60) : '2h'}; applications drops to
              non-class days.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" className="btn btn-sm btn-primary" onClick={applyToday}>
                Apply today
              </button>
              <button type="button" className="btn btn-sm" onClick={applyAlways}>
                Apply to every class day
              </button>
              <button type="button" className="btn btn-sm" onClick={() => setOpen(false)}>
                Leave it
              </button>
            </div>
            {breaches.length > 1 ? (
              <ul className="mt-3 space-y-1">
                {breaches.slice(1).map((breach) => (
                  <li key={breach.key} className="mono text-[12px] text-slate">
                    {breach.label}: short {fmtDuration(breach.deficitMin)}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
