import { createContext, useContext } from 'react';

/**
 * The one clock. `nowMs` advances every second for countdowns; the redux
 * `tick` that drives state advances every 15 seconds. Both come from the same
 * effect in ClockProvider — no component may start its own interval.
 */
export const ClockContext = createContext({ nowMs: Date.now() });

/** @returns {{nowMs: number}} */
export function useClock() {
  return useContext(ClockContext);
}
