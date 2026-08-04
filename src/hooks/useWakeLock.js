import { useEffect, useState } from 'react';

/**
 * Keeps the screen awake during a focus session. Re-acquires the lock when the
 * tab comes back, because the browser drops it whenever the page is hidden.
 *
 * @param {boolean} enabled
 * @returns {{supported: boolean, held: boolean}}
 */
export function useWakeLock(enabled) {
  const supported = typeof navigator !== 'undefined' && 'wakeLock' in navigator;
  const [held, setHeld] = useState(false);

  useEffect(() => {
    if (!supported || !enabled) {
      setHeld(false);
      return undefined;
    }

    let sentinel = null;
    let cancelled = false;

    const release = async () => {
      if (!sentinel) return;
      const current = sentinel;
      sentinel = null;
      setHeld(false);
      try {
        await current.release();
      } catch {
        // Already gone. Nothing to do.
      }
    };

    const acquire = async () => {
      if (cancelled || document.visibilityState !== 'visible' || sentinel) return;
      try {
        sentinel = await navigator.wakeLock.request('screen');
        if (cancelled) {
          release();
          return;
        }
        setHeld(true);
        sentinel.addEventListener('release', () => {
          sentinel = null;
          setHeld(false);
        });
      } catch {
        setHeld(false);
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') acquire();
    };

    acquire();
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisibility);
      release();
    };
  }, [enabled, supported]);

  return { supported, held };
}
