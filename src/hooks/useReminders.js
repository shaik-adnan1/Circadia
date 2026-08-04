/**
 * Drives the reminder ladder.
 *
 * Long `setTimeout`s do not survive a throttled background tab, so this only
 * arms timers for the next minute and otherwise catches up from the 15-second
 * state tick. Anything that came due while the tab was asleep fires once, on
 * the next tick, rather than not at all or forty times.
 */

import { useCallback, useEffect, useRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useToast } from '../app/toastContext.js';
import { playCue } from '../lib/audio.js';
import { onNotificationAction, showNotification } from '../lib/notify.js';
import { actionsFor, eventStillRelevant, isSilenced, planReminders } from '../lib/reminders.js';
import { fmtDuration } from '../lib/time.js';
import {
  selectBlocks,
  selectBreaches,
  selectCurrentBlock,
  selectLastTickAt,
  selectLogicalDate,
  selectReminderSettings,
  selectTodayPrayerTimes,
} from '../store/selectors.js';
import { completeBlock, extendBlock, startBlock } from '../store/todaySlice.js';

/** Arm real timers only this far ahead; the tick catches everything else. */
const HORIZON_MS = 60_000;

export function useReminders() {
  const dispatch = useDispatch();
  const { push } = useToast();

  const blocks = useSelector(selectBlocks);
  const logicalDate = useSelector(selectLogicalDate);
  const reminders = useSelector(selectReminderSettings);
  const prayerTimes = useSelector(selectTodayPrayerTimes);
  const currentBlock = useSelector(selectCurrentBlock);
  const breaches = useSelector(selectBreaches);
  const lastTickAt = useSelector(selectLastTickAt);

  const firedRef = useRef(new Set());
  const lastSweepRef = useRef(Date.now());
  const dayRef = useRef(logicalDate);
  const timersRef = useRef(new Set());

  /** Play, toast, and notify. One place, so every tier behaves the same. */
  const fire = useCallback(
    (event) => {
      if (reminders.sound) playCue(event.tier);

      const toastActions = [];
      if (event.tier === 'start' && event.blockId) {
        toastActions.push({
          label: 'Start',
          onClick: () => dispatch(startBlock(event.blockId, new Date().toISOString())),
        });
      }
      if (event.tier === 'drift' && event.blockId) {
        toastActions.push({
          label: 'Done',
          onClick: () => dispatch(completeBlock(event.blockId, new Date().toISOString())),
        });
        toastActions.push({
          label: '+15 min',
          onClick: () => dispatch(extendBlock(event.blockId, 15)),
        });
      }

      push({
        title: event.title,
        body: event.body,
        tone:
          event.tier === 'breach'
            ? 'breach'
            : event.tier === 'drift'
              ? 'warn'
              : event.tier === 'alarm'
                ? 'info'
                : 'info',
        ttl: event.sticky ? 0 : 7000,
        actions: toastActions,
      });

      showNotification({
        title: event.title,
        body: event.body,
        tag: event.id,
        sticky: event.sticky,
        actions: actionsFor(event, reminders.snoozeMin),
        data: { blockId: event.blockId, tier: event.tier },
      });
    },
    [dispatch, push, reminders.sound, reminders.snoozeMin]
  );

  // Reset the fired set when the logical day turns over.
  useEffect(() => {
    if (dayRef.current !== logicalDate) {
      dayRef.current = logicalDate;
      firedRef.current.clear();
    }
  }, [logicalDate]);

  useEffect(() => {
    const timers = timersRef.current;
    timers.forEach((id) => window.clearTimeout(id));
    timers.clear();

    if (!reminders.enabled) return undefined;

    const now = Date.now();
    const since = lastSweepRef.current;
    lastSweepRef.current = now;

    const events = planReminders({ blocks, logicalDate, reminders, prayerTimes });

    for (const event of events) {
      if (firedRef.current.has(event.id)) continue;
      if (isSilenced(event, currentBlock)) continue;
      if (!eventStillRelevant(event, blocks)) continue;

      if (event.at <= now) {
        // Only fire things that came due since the last sweep. Anything older
        // than that belongs to a session that is over.
        if (event.at >= since - HORIZON_MS) {
          firedRef.current.add(event.id);
          fire(event);
        } else {
          firedRef.current.add(event.id);
        }
        continue;
      }

      if (event.at - now <= HORIZON_MS) {
        const id = window.setTimeout(() => {
          timers.delete(id);
          if (firedRef.current.has(event.id)) return;
          firedRef.current.add(event.id);
          fire(event);
        }, event.at - now);
        timers.add(id);
      }
    }

    return () => {
      timers.forEach((id) => window.clearTimeout(id));
      timers.clear();
    };
  }, [blocks, logicalDate, reminders, prayerTimes, currentBlock, lastTickAt, fire]);

  // Breach tier. Not scheduled — it is a property of the arithmetic, so it is
  // re-evaluated on every tick and announced once per quota per day.
  useEffect(() => {
    if (!reminders.enabled || !reminders.breach) return;
    for (const breach of breaches) {
      const id = `breach:${logicalDate}:${breach.key}`;
      if (firedRef.current.has(id)) continue;
      firedRef.current.add(id);
      fire({
        id,
        tier: 'breach',
        title: `${breach.label} quota cannot be met.`,
        body: `Short by ${fmtDuration(breach.deficitMin)}.`,
        blockId: null,
        sticky: true,
      });
    }
  }, [breaches, logicalDate, reminders.enabled, reminders.breach, fire]);

  // Action buttons on system notifications come back through the SW.
  useEffect(() => {
    const unsubscribe = onNotificationAction(({ action, blockId }) => {
      const nowIso = new Date().toISOString();
      if (action === 'start' && blockId) dispatch(startBlock(blockId, nowIso));
      if (action === 'done' && blockId) dispatch(completeBlock(blockId, nowIso));
      if (action === 'extend' && blockId) dispatch(extendBlock(blockId, 15));
      if (action === 'snooze' && blockId) {
        const delay = reminders.snoozeMin * 60_000;
        const timer = window.setTimeout(() => {
          timersRef.current.delete(timer);
          fire({
            id: `${blockId}:snoozed:${Date.now()}`,
            tier: 'start',
            title: 'Snooze is up.',
            body: 'The block is still not started.',
            blockId,
            sticky: false,
          });
        }, delay);
        timersRef.current.add(timer);
      }
    });
    return unsubscribe;
  }, [dispatch, fire, reminders.snoozeMin]);
}
