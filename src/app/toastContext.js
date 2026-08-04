import { createContext, useContext } from 'react';

/**
 * @typedef {Object} ToastInput
 * @property {string} title
 * @property {string=} body
 * @property {'info'|'success'|'warn'|'breach'=} tone
 * @property {number=} ttl milliseconds; 0 means it stays until dismissed
 * @property {Array<{label: string, onClick: Function}>=} actions
 */

export const ToastContext = createContext({
  /** @param {ToastInput} _input */
  push: (_input) => '',
  dismiss: (_id) => {},
});

/** @returns {{push: (input: ToastInput) => string, dismiss: (id: string) => void}} */
export function useToast() {
  return useContext(ToastContext);
}
