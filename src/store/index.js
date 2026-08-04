import { combineReducers, configureStore } from '@reduxjs/toolkit';
import {
  FLUSH,
  PAUSE,
  PERSIST,
  PURGE,
  REGISTER,
  REHYDRATE,
  createTransform,
  persistReducer,
  persistStore,
} from 'redux-persist';

import { idbStorage } from './idbStorage.js';
import { reportRecovery } from '../lib/recovery.js';
import { seedQuotas, seedTemplates } from '../lib/seed.js';
import { validatePersistedShape } from '../models/validators.js';

import scheduleReducer from './scheduleSlice.js';
import todayReducer from './todaySlice.js';
import todosReducer from './todosSlice.js';
import historyReducer from './historySlice.js';
import settingsReducer, { settingsDefaults } from './settingsSlice.js';

const rootReducer = combineReducers({
  schedule: scheduleReducer,
  today: todayReducer,
  todos: todosReducer,
  history: historyReducer,
  settings: settingsReducer,
});

/** What a slice falls back to when its stored blob does not survive validation. */
const SAFE_DEFAULTS = {
  schedule: () => ({ templates: seedTemplates(), quotas: seedQuotas() }),
  todos: () => ({ byId: {}, allIds: [] }),
  history: () => ({ byDate: {} }),
  settings: () => undefined,
  today: () => undefined,
};

/**
 * Stored settings sit on top of current defaults, one level deep, so a setting
 * added in a later version is not `undefined` for anyone who already has a
 * saved blob.
 * @param {Object|undefined} stored
 */
function mergeSettings(stored) {
  const base = settingsDefaults();
  if (!stored || typeof stored !== 'object') return base;
  const out = { ...base };
  for (const [key, value] of Object.entries(stored)) {
    const fallback = base[key];
    if (
      fallback &&
      typeof fallback === 'object' &&
      !Array.isArray(fallback) &&
      value &&
      typeof value === 'object' &&
      !Array.isArray(value)
    ) {
      out[key] = { ...fallback, ...value };
    } else if (value !== undefined) {
      out[key] = value;
    }
  }
  return out;
}

/**
 * Everything read back out of IndexedDB goes through the validators. A slice
 * that fails is replaced with a safe default and the user is told, rather than
 * being handed a white screen.
 */
const validationTransform = createTransform(
  (inbound) => inbound,
  (outbound, key) => {
    try {
      const { state, warnings } = validatePersistedShape({ [key]: outbound });
      warnings.forEach(reportRecovery);
      if (key === 'settings') return mergeSettings(state.settings);
      if (state[key] !== undefined) return state[key];
      const fallback = SAFE_DEFAULTS[key];
      return fallback ? fallback() : outbound;
    } catch (err) {
      console.error('[circadia] rehydration failed for', key, err);
      reportRecovery(`Saved "${key}" could not be read. Started that part fresh.`);
      const fallback = SAFE_DEFAULTS[key];
      return fallback ? fallback() : undefined;
    }
  },
  { whitelist: ['schedule', 'todos', 'history', 'settings', 'today'] }
);

/**
 * `today` is persisted so a refresh does not throw away the day's work, but it
 * is never trusted: `activeBlockId` is dropped by the validator and the active
 * block is recomputed from the wall clock by the `reconcile` reducer on boot.
 */
const persistConfig = {
  key: 'circadia',
  version: 1,
  storage: idbStorage,
  whitelist: ['schedule', 'todos', 'history', 'settings', 'today'],
  transforms: [validationTransform],
  throttle: 1000,
  migrate: (state) => Promise.resolve(state),
};

export const store = configureStore({
  reducer: persistReducer(persistConfig, rootReducer),
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      serializableCheck: {
        ignoredActions: [FLUSH, REHYDRATE, PAUSE, PERSIST, PURGE, REGISTER],
      },
      immutableCheck: { warnAfter: 128 },
    }),
  devTools: import.meta.env.DEV,
});

export const persistor = persistStore(store);
