import { useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useToast } from '../app/toastContext.js';
import { unlockAudio } from '../lib/audio.js';
import { categoryColor } from '../lib/colors.js';
import { buildExport, downloadExport, parseImport, readFile } from '../lib/dataIO.js';
import { currentPermission, notificationsSupported, requestPermission } from '../lib/notify.js';
import { QUOTA_LABELS } from '../lib/seed.js';
import { clockLabel, fmtDuration, parseClock } from '../lib/time.js';
import { CATEGORIES, CATEGORY_LABELS, WEEKDAYS } from '../models/types.js';
import { wipeStorage } from '../store/idbStorage.js';
import {
  addTemplate,
  removeTemplate,
  resetSchedule,
  setQuota,
  undoRebalanceClassDays,
  updateTemplate,
} from '../store/scheduleSlice.js';
import {
  setNotificationPermission,
  setPomodoroSetting,
  setReducedMotion,
  setReminderSetting,
  setWakeLock,
} from '../store/settingsSlice.js';
import { selectQuotaDefs, selectSettings, selectTemplates } from '../store/selectors.js';
import { applyImport, rebuildToday } from '../store/thunks.js';

const REMINDER_TOGGLES = [
  { key: 'enabled', label: 'Reminders on', hint: 'Master switch for the whole ladder.' },
  { key: 'nudge', label: 'Nudge', hint: 'Quiet chime before a block starts.' },
  { key: 'start', label: 'Start', hint: 'Fires two minutes in if you have not started.' },
  { key: 'drift', label: 'Drift', hint: 'Persistent, once a block runs 25% over.' },
  { key: 'breach', label: 'Breach', hint: 'When a quota can no longer be met.' },
  { key: 'alarms', label: 'Fixed alarms', hint: '01:45, 01:55, 05:25, 05:30, 05:55.' },
  { key: 'prayerAlarms', label: 'Prayer times', hint: 'Fetched for Mumbai, cached offline.' },
  { key: 'sound', label: 'Audio cues', hint: 'A different tone per tier.' },
];

export default function Plan() {
  const dispatch = useDispatch();
  const { push } = useToast();
  const templates = useSelector(selectTemplates);
  const quotas = useSelector(selectQuotaDefs);
  const settings = useSelector(selectSettings);
  const state = useSelector((s) => s);
  const fileRef = useRef(null);
  const [confirmWipe, setConfirmWipe] = useState(false);

  const ordered = templates.slice().sort((a, b) => a.startMin - b.startMin);

  const patch = (id, changes) => {
    dispatch(updateTemplate(id, changes));
    dispatch(rebuildToday());
  };

  const toggleDay = (template, day) => {
    const days = template.days.includes(day)
      ? template.days.filter((d) => d !== day)
      : [...template.days, day];
    if (days.length === 0) {
      push({ title: 'A block needs at least one day.', tone: 'warn' });
      return;
    }
    patch(template.id, { days });
  };

  const onExport = () => {
    downloadExport(buildExport(state), state.today.logicalDate);
    push({ title: 'Exported.', body: 'A JSON file with every slice is in your downloads.', tone: 'success' });
  };

  const onImportFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const text = await readFile(file);
      const result = parseImport(text);
      if (!result.ok) {
        push({ title: 'Import failed.', body: result.error, tone: 'breach', ttl: 12000 });
        return;
      }
      dispatch(applyImport(result.state));
      result.warnings.forEach((warning) =>
        push({ title: 'Imported with changes', body: warning, tone: 'warn', ttl: 10000 })
      );
      push({ title: 'Imported.', body: 'Schedule, todos, history and settings replaced.', tone: 'success' });
    } catch (err) {
      push({ title: 'Import failed.', body: err.message, tone: 'breach' });
    }
  };

  const onWipe = async () => {
    await wipeStorage();
    window.location.reload();
  };

  const askForNotifications = async () => {
    unlockAudio();
    const permission = await requestPermission();
    dispatch(setNotificationPermission(permission));
    push({
      title: permission === 'granted' ? 'Notifications on.' : 'Notifications stayed off.',
      body:
        permission === 'granted'
          ? 'Reminders will now reach you outside the tab.'
          : 'Reminders will still appear in the app while it is open.',
      tone: permission === 'granted' ? 'success' : 'warn',
    });
  };

  return (
    <div className="mx-auto max-w-[1100px] px-3 pb-24 pt-6 sm:px-6">
      <header>
        <h1 className="screen-title">Plan</h1>
        <p className="mono mt-2 text-[12px] text-slate">
          Every time in the schedule is editable here. Changes rebuild today without losing what
          you have already logged.
        </p>
      </header>

      {/* ------------------------------------------------------- schedule -- */}
      <section className="mt-8 border-t border-hairline pt-5">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 className="display text-[22px]">Blocks</h2>
          <div className="flex gap-2">
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                dispatch(
                  addTemplate({
                    id: `custom-${Date.now().toString(36)}`,
                    title: 'New block',
                    category: 'career',
                    layer: 'foreground',
                    startMin: 480,
                    durationMin: 60,
                    days: [...WEEKDAYS],
                    quotaKey: undefined,
                    locked: false,
                  })
                );
                dispatch(rebuildToday());
              }}
            >
              Add block
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                dispatch(undoRebalanceClassDays());
                dispatch(rebuildToday());
              }}
              title="Put the 13:30 applications hour back on every day"
            >
              Undo rebalance
            </button>
            <button
              type="button"
              className="btn btn-sm btn-danger"
              onClick={() => {
                dispatch(resetSchedule());
                dispatch(rebuildToday());
                push({ title: 'Schedule reset to the default.', tone: 'warn' });
              }}
            >
              Reset schedule
            </button>
          </div>
        </div>

        <ul className="mt-4 space-y-2">
          {ordered.map((template) => (
            <li
              key={template.id}
              className="bg-ink-2/50 px-3 py-2.5"
              style={{ boxShadow: `inset 2px 0 0 0 ${categoryColor(template.category)}` }}
            >
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-[minmax(0,2fr)_repeat(4,minmax(0,1fr))_auto]">
                <label className="col-span-2 block sm:col-span-1">
                  <span className="label">Title</span>
                  <input
                    className="field mt-1"
                    value={template.title}
                    onChange={(event) => patch(template.id, { title: event.target.value })}
                  />
                </label>

                <label className="block">
                  <span className="label">Start</span>
                  <input
                    type="time"
                    className="field mono mt-1"
                    value={clockLabel(template.startMin)}
                    onChange={(event) =>
                      patch(template.id, { startMin: parseClock(event.target.value) })
                    }
                  />
                </label>

                <label className="block">
                  <span className="label">Minutes</span>
                  <input
                    type="number"
                    min="5"
                    max="1440"
                    step="5"
                    className="field mono mt-1"
                    value={template.durationMin}
                    onChange={(event) =>
                      patch(template.id, { durationMin: Number(event.target.value) || 5 })
                    }
                  />
                </label>

                <label className="block">
                  <span className="label">Category</span>
                  <select
                    className="field mt-1"
                    value={template.category}
                    onChange={(event) => patch(template.id, { category: event.target.value })}
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {CATEGORY_LABELS[c]}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="label">Quota</span>
                  <select
                    className="field mt-1"
                    value={template.quotaKey || ''}
                    onChange={(event) =>
                      patch(template.id, { quotaKey: event.target.value || undefined })
                    }
                  >
                    <option value="">none</option>
                    {Object.keys(quotas).map((key) => (
                      <option key={key} value={key}>
                        {QUOTA_LABELS[key] || key}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="col-span-2 flex items-end justify-end gap-2 sm:col-span-1">
                  <button
                    type="button"
                    className="btn btn-sm btn-danger"
                    onClick={() => {
                      dispatch(removeTemplate(template.id));
                      dispatch(rebuildToday());
                    }}
                  >
                    Delete
                  </button>
                </div>
              </div>

              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
                <div className="flex flex-wrap gap-1">
                  {WEEKDAYS.map((day) => {
                    const on = template.days.includes(day);
                    return (
                      <button
                        key={day}
                        type="button"
                        onClick={() => toggleDay(template, day)}
                        className="chip"
                        aria-pressed={on}
                        style={{
                          color: on ? 'var(--ink)' : 'var(--slate)',
                          background: on ? 'var(--bone)' : 'transparent',
                          borderColor: on ? 'var(--bone)' : 'var(--hairline-strong)',
                        }}
                      >
                        {day}
                      </button>
                    );
                  })}
                </div>

                <label className="flex items-center gap-1.5 text-[12px] text-slate">
                  <input
                    type="checkbox"
                    className="h-3.5 w-3.5 accent-[var(--teal)]"
                    checked={template.layer === 'background'}
                    onChange={(event) =>
                      patch(template.id, {
                        layer: event.target.checked ? 'background' : 'foreground',
                      })
                    }
                  />
                  background window
                </label>

                <label className="flex items-center gap-1.5 text-[12px] text-slate">
                  <input
                    type="checkbox"
                    className="h-3.5 w-3.5 accent-[var(--teal)]"
                    checked={template.locked}
                    onChange={(event) => patch(template.id, { locked: event.target.checked })}
                  />
                  locked (never auto-moved)
                </label>

                <span className="mono ml-auto text-[11px] text-slate">
                  {clockLabel(template.startMin)}–
                  {clockLabel(template.startMin + template.durationMin)} ·{' '}
                  {fmtDuration(template.durationMin)}
                </span>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {/* --------------------------------------------------------- quotas -- */}
      <section className="mt-10 border-t border-hairline pt-5">
        <h2 className="display text-[22px]">Quotas</h2>
        <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Object.entries(quotas).map(([key, def]) => (
            <li key={key} className="bg-ink-2/50 px-3 py-2.5">
              <p className="text-[13px] text-bone">{QUOTA_LABELS[key] || key}</p>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {typeof def.targetCount === 'number' ? (
                  <label className="block">
                    <span className="label">Target count</span>
                    <input
                      type="number"
                      min="0"
                      max="20"
                      className="field mono mt-1"
                      value={def.targetCount}
                      onChange={(event) =>
                        dispatch(setQuota(key, { targetCount: Number(event.target.value) || 0 }))
                      }
                    />
                  </label>
                ) : (
                  <label className="block">
                    <span className="label">Target hours</span>
                    <input
                      type="number"
                      min="0"
                      max="16"
                      step="0.5"
                      className="field mono mt-1"
                      value={def.targetHours ?? 0}
                      onChange={(event) =>
                        dispatch(setQuota(key, { targetHours: Number(event.target.value) || 0 }))
                      }
                    />
                  </label>
                )}
                <label className="block">
                  <span className="label">Type</span>
                  <select
                    className="field mt-1"
                    value={def.type}
                    onChange={(event) => dispatch(setQuota(key, { type: event.target.value }))}
                  >
                    <option value="daily">daily</option>
                    <option value="weeklyAverage">weekly average</option>
                  </select>
                </label>
              </div>
              {def.note ? <p className="mt-2 text-[11px] text-slate">{def.note}</p> : null}
            </li>
          ))}
        </ul>
      </section>

      {/* ------------------------------------------------------ reminders -- */}
      <section className="mt-10 border-t border-hairline pt-5">
        <h2 className="display text-[22px]">Reminders</h2>
        <p className="mt-2 max-w-[620px] text-[12px] leading-relaxed text-slate">
          Nudge, start and drift are silenced during sleep and meeting blocks. Breaches and the
          fixed wake alarms are not — the 05:25 and 05:30 alarms exist precisely to interrupt
          sleep.
        </p>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {REMINDER_TOGGLES.map((toggle) => (
            <label key={toggle.key} className="flex gap-2 bg-ink-2/50 px-3 py-2.5">
              <input
                type="checkbox"
                className="mt-[3px] h-3.5 w-3.5 shrink-0 accent-[var(--teal)]"
                checked={Boolean(settings.reminders[toggle.key])}
                onChange={(event) =>
                  dispatch(setReminderSetting(toggle.key, event.target.checked))
                }
              />
              <span className="min-w-0">
                <span className="block text-[13px] text-bone">{toggle.label}</span>
                <span className="block text-[11px] leading-snug text-slate">{toggle.hint}</span>
              </span>
            </label>
          ))}
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <label className="block">
            <span className="label">Nudge lead (min)</span>
            <input
              type="number"
              min="1"
              max="60"
              className="field mono mt-1"
              value={settings.reminders.leadMin}
              onChange={(event) =>
                dispatch(setReminderSetting('leadMin', Number(event.target.value) || 10))
              }
            />
          </label>
          <label className="block">
            <span className="label">Snooze (min)</span>
            <input
              type="number"
              min="1"
              max="30"
              className="field mono mt-1"
              value={settings.reminders.snoozeMin}
              onChange={(event) =>
                dispatch(setReminderSetting('snoozeMin', Number(event.target.value) || 5))
              }
            />
          </label>
          <div>
            <span className="label">Browser permission</span>
            <div className="mt-1 flex items-center gap-2">
              <span className="mono text-[13px] text-bone">
                {notificationsSupported() ? currentPermission() : 'unsupported'}
              </span>
              {notificationsSupported() && currentPermission() === 'default' ? (
                <button type="button" className="btn btn-sm" onClick={askForNotifications}>
                  Allow
                </button>
              ) : null}
            </div>
          </div>
        </div>

        <p className="mono mt-3 text-[11px] text-slate">
          Prayer times: {settings.prayerTimes.source === 'network' ? 'from Aladhan' : settings.prayerTimes.source === 'fallback' ? 'offline fallback' : 'not fetched yet'}
        </p>
      </section>

      {/* --------------------------------------------------------- motion -- */}
      <section className="mt-10 border-t border-hairline pt-5">
        <h2 className="display text-[22px]">Session</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="flex gap-2 bg-ink-2/50 px-3 py-2.5">
            <input
              type="checkbox"
              className="mt-[3px] h-3.5 w-3.5 shrink-0 accent-[var(--teal)]"
              checked={settings.reducedMotion}
              onChange={(event) => dispatch(setReducedMotion(event.target.checked))}
            />
            <span>
              <span className="block text-[13px] text-bone">Reduced motion</span>
              <span className="block text-[11px] leading-snug text-slate">
                Turns off smooth scrolling and all scroll animation.
              </span>
            </span>
          </label>

          <label className="flex gap-2 bg-ink-2/50 px-3 py-2.5">
            <input
              type="checkbox"
              className="mt-[3px] h-3.5 w-3.5 shrink-0 accent-[var(--teal)]"
              checked={settings.wakeLock}
              onChange={(event) => dispatch(setWakeLock(event.target.checked))}
            />
            <span>
              <span className="block text-[13px] text-bone">Keep screen awake</span>
              <span className="block text-[11px] leading-snug text-slate">
                While a block is running on the Focus screen.
              </span>
            </span>
          </label>

          <label className="block bg-ink-2/50 px-3 py-2.5">
            <span className="label">Pomodoro focus (min)</span>
            <input
              type="number"
              min="5"
              max="120"
              className="field mono mt-1"
              value={settings.pomodoro.focusMin}
              onChange={(event) =>
                dispatch(setPomodoroSetting('focusMin', Number(event.target.value) || 50))
              }
            />
          </label>

          <label className="block bg-ink-2/50 px-3 py-2.5">
            <span className="label">Pomodoro break (min)</span>
            <input
              type="number"
              min="1"
              max="60"
              className="field mono mt-1"
              value={settings.pomodoro.breakMin}
              onChange={(event) =>
                dispatch(setPomodoroSetting('breakMin', Number(event.target.value) || 10))
              }
            />
          </label>
        </div>
      </section>

      {/* ----------------------------------------------------------- data -- */}
      <section className="mt-10 border-t border-hairline pt-5">
        <h2 className="display text-[22px]">Data</h2>
        <p className="mt-2 max-w-[620px] text-[12px] leading-relaxed text-slate">
          Everything lives in this browser&apos;s IndexedDB. There is no account and no server.
          Export produces a JSON file that re-imports without loss.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" className="btn" onClick={onExport}>
            Export JSON
          </button>
          <button type="button" className="btn" onClick={() => fileRef.current?.click()}>
            Import JSON
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={onImportFile}
          />
          {confirmWipe ? (
            <>
              <button type="button" className="btn btn-danger" onClick={onWipe}>
                Yes, erase everything
              </button>
              <button type="button" className="btn" onClick={() => setConfirmWipe(false)}>
                Cancel
              </button>
            </>
          ) : (
            <button type="button" className="btn btn-danger" onClick={() => setConfirmWipe(true)}>
              Erase all data
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
