import { useEffect, useMemo, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { useDispatch } from 'react-redux';
import { ClockContext } from './clockContext.js';
import { tick } from '../store/todaySlice.js';
import { ensureCurrentDay, ensurePrayerTimes } from '../store/thunks.js';

const DISPLAY_MS = 1000;
const STATE_TICK_MS = 15_000;

/**
 * Every interval in the app lives here. One second for the display clock,
 * fifteen for the state tick, plus a forced catch-up whenever the tab comes
 * back so a backgrounded phone does not show a frozen countdown.
 */
export default function ClockProvider({ children }) {
  const dispatch = useDispatch();
  const [nowMs, setNowMs] = useState(() => Date.now());
  const lastStateTickRef = useRef(0);

  useEffect(() => {
    let cancelled = false;

    const beat = () => {
      if (cancelled) return;
      const now = Date.now();
      setNowMs(now);
      if (now - lastStateTickRef.current >= STATE_TICK_MS) {
        lastStateTickRef.current = now;
        const iso = new Date(now).toISOString();
        const rolled = dispatch(ensureCurrentDay(iso));
        dispatch(tick(iso));
        if (rolled) dispatch(ensurePrayerTimes());
      }
    };

    beat();
    const id = window.setInterval(beat, DISPLAY_MS);

    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        lastStateTickRef.current = 0;
        beat();
      }
    };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      cancelled = true;
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [dispatch]);

  const value = useMemo(() => ({ nowMs }), [nowMs]);

  return <ClockContext.Provider value={value}>{children}</ClockContext.Provider>;
}

ClockProvider.propTypes = {
  children: PropTypes.node,
};
