import { useEffect, useRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import gsap from 'gsap';
import QuotaStrip from '../components/QuotaStrip.jsx';
import Timeline from '../components/Timeline.jsx';
import TodoDrawer from '../components/TodoDrawer.jsx';
import { useToast } from '../app/toastContext.js';
import { currentPermission, notificationsSupported, requestPermission } from '../lib/notify.js';
import { unlockAudio } from '../lib/audio.js';
import { dateLabel, fmtDuration } from '../lib/time.js';
import { isClassDay } from '../lib/seed.js';
import { useMotion } from '../motion/motionContext.js';
import {
  selectBackgroundWindow,
  selectDayProgress,
  selectLogicalDate,
  selectRolledTodos,
  selectSettings,
  selectWeekday,
} from '../store/selectors.js';
import { setNotificationPermission } from '../store/settingsSlice.js';

export default function Today() {
  const dispatch = useDispatch();
  const { push } = useToast();
  const { reduced } = useMotion();

  const logicalDate = useSelector(selectLogicalDate);
  const weekday = useSelector(selectWeekday);
  const progress = useSelector(selectDayProgress);
  const backgroundWindow = useSelector(selectBackgroundWindow);
  const rolled = useSelector(selectRolledTodos);
  const settings = useSelector(selectSettings);

  const rootRef = useRef(null);

  // One coherent page-load moment: header, quota strip, then the timeline.
  useEffect(() => {
    if (reduced || !rootRef.current) return undefined;
    const ctx = gsap.context(() => {
      gsap
        .timeline({ defaults: { ease: 'power3.out' } })
        .from('[data-load="head"]', { y: 16, opacity: 0, duration: 0.5 })
        .from('[data-load="quotas"]', { y: 12, opacity: 0, duration: 0.45 }, '-=0.3')
        .from('[data-load="drawer"]', { y: 12, opacity: 0, duration: 0.45 }, '-=0.35');
    }, rootRef);
    return () => ctx.revert();
  }, [reduced]);

  const askForNotifications = async () => {
    unlockAudio();
    const permission = await requestPermission();
    dispatch(setNotificationPermission(permission));
    push({
      title:
        permission === 'granted'
          ? 'Notifications on.'
          : 'Notifications stayed off.',
      body:
        permission === 'granted'
          ? 'Nudge, start, drift and breach reminders will now reach you outside the tab.'
          : 'Reminders will still appear in the app while it is open.',
      tone: permission === 'granted' ? 'success' : 'warn',
    });
  };

  const showNotificationPrompt =
    notificationsSupported() &&
    currentPermission() === 'default' &&
    !settings.onboardedNotifications;

  return (
    <div ref={rootRef} className="mx-auto max-w-[1400px] px-3 py-4 sm:px-5 sm:py-6">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-8">
        <div className="min-w-0">
          <header data-load="head" className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
            <div>
              <h1 className="screen-title">Today</h1>
              <p className="mono mt-1 text-[12px] text-slate">
                {dateLabel(logicalDate)} · {isClassDay(weekday) ? 'class day' : 'non-class day'} ·
                day runs 05:30 → 02:00
              </p>
            </div>
            <dl className="mono flex gap-5 text-[11px]">
              <div>
                <dt className="label">Blocks</dt>
                <dd className="text-[15px] text-bone">
                  {progress.done}/{progress.total}
                </dd>
              </div>
              <div>
                <dt className="label">Office</dt>
                <dd className="text-[15px] text-bone">
                  {fmtDuration(backgroundWindow.loggedMin)}
                </dd>
              </div>
              <div>
                <dt className="label">Left today</dt>
                <dd className="text-[15px] text-bone">{fmtDuration(progress.remainingMin)}</dd>
              </div>
            </dl>
          </header>

          {showNotificationPrompt ? (
            <div className="mt-4 border border-hairline bg-ink-2 px-3 py-2.5">
              <p className="text-[13px] leading-snug text-bone">
                Reminders only work outside this tab if the browser is allowed to notify you.
              </p>
              <p className="mt-1 text-[12px] leading-snug text-slate">
                Nothing is sent anywhere — the notifications are generated on this device.
              </p>
              <div className="mt-2.5 flex gap-2">
                <button type="button" className="btn btn-sm btn-primary" onClick={askForNotifications}>
                  Allow notifications
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => dispatch(setNotificationPermission(currentPermission()))}
                >
                  Not now
                </button>
              </div>
            </div>
          ) : null}

          {rolled.length > 0 ? (
            <p className="mono mt-4 text-[11px]" style={{ color: 'var(--rust)' }}>
              {rolled.length} todo{rolled.length === 1 ? '' : 's'} rolled over from earlier days.
            </p>
          ) : null}

          <div data-load="quotas" className="mt-5">
            <QuotaStrip />
          </div>

          <div className="mt-6 border-t border-hairline pt-4">
            <Timeline />
          </div>
        </div>

        <aside
          data-load="drawer"
          className="lg:sticky lg:top-[calc(var(--nowbar-h)+16px)] lg:h-[calc(100dvh-var(--nowbar-h)-32px)]"
        >
          <TodoDrawer />
        </aside>
      </div>
    </div>
  );
}
