import { createSlice } from '@reduxjs/toolkit';

const initialState = {
  reminders: {
    enabled: true,
    nudge: true,
    start: true,
    drift: true,
    breach: true,
    alarms: true,
    prayerAlarms: true,
    leadMin: 10,
    sound: true,
    snoozeMin: 5,
    /** Mirrors Notification.permission. Never assume, always re-read. */
    permission: 'default',
  },
  /** @type {{byDate: Object.<string, Object.<string,string>>, source: string}} */
  prayerTimes: {
    byDate: {},
    source: 'none',
  },
  reducedMotion: false,
  pomodoro: {
    enabled: false,
    focusMin: 50,
    breakMin: 10,
  },
  wakeLock: true,
  onboardedNotifications: false,
};

/**
 * Exported so rehydration can merge a stored blob on top of current defaults.
 * Without this, adding a new setting would read as `undefined` for every
 * existing user.
 * @returns {typeof initialState}
 */
export function settingsDefaults() {
  return JSON.parse(JSON.stringify(initialState));
}

const settingsSlice = createSlice({
  name: 'settings',
  initialState,
  reducers: {
    setReminderSetting: {
      reducer(state, action) {
        const { key, value } = action.payload;
        state.reminders[key] = value;
      },
      prepare: (key, value) => ({ payload: { key, value } }),
    },
    setPomodoroSetting: {
      reducer(state, action) {
        const { key, value } = action.payload;
        state.pomodoro[key] = value;
      },
      prepare: (key, value) => ({ payload: { key, value } }),
    },
    setReducedMotion(state, action) {
      state.reducedMotion = action.payload;
    },
    setWakeLock(state, action) {
      state.wakeLock = action.payload;
    },
    setNotificationPermission(state, action) {
      state.reminders.permission = action.payload;
      state.onboardedNotifications = true;
    },
    setPrayerTimes: {
      reducer(state, action) {
        const { date, timings, source } = action.payload;
        state.prayerTimes.byDate[date] = timings;
        state.prayerTimes.source = source;
        // Two weeks of cached times is plenty; drop anything older.
        const dates = Object.keys(state.prayerTimes.byDate).sort();
        while (dates.length > 14) {
          const oldest = dates.shift();
          delete state.prayerTimes.byDate[oldest];
        }
      },
      prepare: (date, timings, source) => ({ payload: { date, timings, source } }),
    },
    replaceSettings(state, action) {
      return { ...state, ...action.payload };
    },
  },
});

export const {
  setReminderSetting,
  setPomodoroSetting,
  setReducedMotion,
  setWakeLock,
  setNotificationPermission,
  setPrayerTimes,
  replaceSettings,
} = settingsSlice.actions;

export default settingsSlice.reducer;
