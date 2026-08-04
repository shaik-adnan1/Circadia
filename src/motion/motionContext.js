import { createContext, useContext } from 'react';

/**
 * @typedef {Object} MotionState
 * @property {boolean} reduced   honour prefers-reduced-motion or the user's setting
 * @property {Object|null} lenis the smooth-scroll instance, null when reduced
 */

export const MotionContext = createContext({ reduced: false, lenis: null });

/** @returns {MotionState} */
export function useMotion() {
  return useContext(MotionContext);
}
