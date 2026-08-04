import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { ToastContext } from './toastContext.js';
import { drainRecovery, onRecovery } from '../lib/recovery.js';

let seq = 0;

const TONE_RULE = {
  info: 'var(--slate)',
  success: 'var(--teal)',
  warn: 'var(--amber)',
  breach: 'var(--rust)',
};

/**
 * In-app toasts. Every notification the app fires also lands here, so the
 * escalation ladder still works when the browser has denied notifications.
 */
export default function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const timers = useRef(new Map());

  const dismiss = useCallback((id) => {
    setToasts((list) => list.filter((t) => t.id !== id));
    const timer = timers.current.get(id);
    if (timer) {
      window.clearTimeout(timer);
      timers.current.delete(id);
    }
  }, []);

  const push = useCallback(
    (input) => {
      seq += 1;
      const id = `toast-${seq}`;
      const ttl = input.ttl === undefined ? 6000 : input.ttl;
      setToasts((list) => [...list.slice(-4), { ...input, id, tone: input.tone || 'info' }]);
      if (ttl > 0) {
        const timer = window.setTimeout(() => dismiss(id), ttl);
        timers.current.set(id, timer);
      }
      return id;
    },
    [dismiss]
  );

  useEffect(() => {
    const map = timers.current;
    return () => {
      map.forEach((timer) => window.clearTimeout(timer));
      map.clear();
    };
  }, []);

  // Rehydration warnings queue up before the tree mounts; collect them here.
  useEffect(() => {
    const flush = (messages) => {
      if (messages.length === 0) return;
      drainRecovery().forEach((message) =>
        push({ title: 'Recovered saved data', body: message, tone: 'warn', ttl: 12000 })
      );
    };
    const unsubscribe = onRecovery(flush);
    return unsubscribe;
  }, [push]);

  const value = useMemo(() => ({ push, dismiss }), [push, dismiss]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        className="pointer-events-none fixed bottom-3 left-1/2 z-[60] flex w-[min(440px,calc(100vw-24px))] -translate-x-1/2 flex-col gap-2 sm:bottom-5 sm:left-auto sm:right-5 sm:translate-x-0"
        role="region"
        aria-label="Notifications"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            role="status"
            className="animate-toast-in pointer-events-auto rounded bg-ink-2 px-3 py-2.5 shadow-[0_8px_32px_rgba(0,0,0,0.55)]"
            style={{ boxShadow: `inset 2px 0 0 0 ${TONE_RULE[toast.tone]}` }}
          >
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-medium leading-snug text-bone">{toast.title}</p>
                {toast.body ? (
                  <p className="mt-0.5 text-[12px] leading-snug text-slate">{toast.body}</p>
                ) : null}
                {toast.actions?.length ? (
                  <div className="mt-2 flex gap-2">
                    {toast.actions.map((action) => (
                      <button
                        key={action.label}
                        type="button"
                        className="btn btn-sm"
                        onClick={() => {
                          action.onClick();
                          dismiss(toast.id);
                        }}
                      >
                        {action.label}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
              <button
                type="button"
                aria-label="Dismiss"
                className="mono -mr-1 -mt-1 shrink-0 rounded px-1.5 py-0.5 text-[13px] leading-none text-slate transition-colors hover:text-bone"
                onClick={() => dismiss(toast.id)}
              >
                ×
              </button>
            </div>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

ToastProvider.propTypes = {
  children: PropTypes.node,
};
