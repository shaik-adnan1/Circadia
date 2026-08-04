/**
 * Export / import. The file this produces must re-import losslessly, so it is
 * a straight dump of the persisted slices plus a version stamp.
 */

import { validatePersistedShape } from '../models/validators.js';

export const EXPORT_VERSION = 1;

/**
 * @param {Object} state full redux state
 * @returns {Object}
 */
export function buildExport(state) {
  return {
    app: 'circadia',
    version: EXPORT_VERSION,
    exportedAt: new Date().toISOString(),
    state: {
      schedule: state.schedule,
      today: state.today,
      todos: state.todos,
      history: state.history,
      settings: state.settings,
    },
  };
}

/**
 * @param {Object} payload result of buildExport
 * @param {string} logicalDate used in the filename
 */
export function downloadExport(payload, logicalDate) {
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `circadia-${logicalDate}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Give the browser a beat to start the download before revoking.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * @param {string} text file contents
 * @returns {{ok: true, state: Object, warnings: string[]} | {ok: false, error: string}}
 */
export function parseImport(text) {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, error: 'That file is not valid JSON.' };
  }
  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'That file does not contain Circadia data.' };
  }
  if (parsed.app !== 'circadia') {
    return { ok: false, error: 'That file was not exported by Circadia.' };
  }
  if (typeof parsed.version !== 'number' || parsed.version > EXPORT_VERSION) {
    return {
      ok: false,
      error: `That file is version ${parsed.version}. This build reads up to version ${EXPORT_VERSION}.`,
    };
  }
  const { state, warnings } = validatePersistedShape(parsed.state);
  if (!state.schedule && !state.history && !state.todos) {
    return { ok: false, error: 'Nothing in that file survived validation.' };
  }
  return { ok: true, state, warnings };
}

/**
 * @param {File} file
 * @returns {Promise<string>}
 */
export function readFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read that file.'));
    reader.readAsText(file);
  });
}
