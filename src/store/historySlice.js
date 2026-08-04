import { createSlice } from '@reduxjs/toolkit';

/** @type {{byDate: Object.<string, import('../models/types.js').DayLog>}} */
const initialState = {
  byDate: {},
};

const historySlice = createSlice({
  name: 'history',
  initialState,
  reducers: {
    /** Freeze a finished logical day. Idempotent — re-rolling overwrites. */
    rollDay(state, action) {
      const log = action.payload;
      state.byDate[log.logicalDate] = log;
    },
    removeDay(state, action) {
      delete state.byDate[action.payload];
    },
    replaceHistory(state, action) {
      state.byDate = action.payload;
    },
    clearHistory(state) {
      state.byDate = {};
    },
  },
});

export const { rollDay, removeDay, replaceHistory, clearHistory } = historySlice.actions;

export default historySlice.reducer;
