import { createSlice } from '@reduxjs/toolkit';
import { seedQuotas, seedTemplates } from '../lib/seed.js';

const initialState = {
  templates: seedTemplates(),
  quotas: seedQuotas(),
};

const scheduleSlice = createSlice({
  name: 'schedule',
  initialState,
  reducers: {
    updateTemplate: {
      reducer(state, action) {
        const { id, patch } = action.payload;
        const tpl = state.templates.find((t) => t.id === id);
        if (!tpl) return;
        Object.assign(tpl, patch);
        tpl.startMin = Math.min(1439, Math.max(0, Math.round(tpl.startMin)));
        tpl.durationMin = Math.min(1440, Math.max(5, Math.round(tpl.durationMin)));
      },
      prepare: (id, patch) => ({ payload: { id, patch } }),
    },
    addTemplate(state, action) {
      state.templates.push(action.payload);
    },
    removeTemplate(state, action) {
      state.templates = state.templates.filter((t) => t.id !== action.payload);
    },
    setQuota: {
      reducer(state, action) {
        const { key, patch } = action.payload;
        state.quotas[key] = { ...(state.quotas[key] || { type: 'daily' }), ...patch };
      },
      prepare: (key, patch) => ({ payload: { key, patch } }),
    },
    resetSchedule(state) {
      state.templates = seedTemplates();
      state.quotas = seedQuotas();
    },
    replaceSchedule(state, action) {
      state.templates = action.payload.templates;
      state.quotas = action.payload.quotas;
    },
    /**
     * The class-day interview-prep fix, made permanent: on class days the
     * 13:30 applications hour becomes interview prep. Applications keeps its
     * non-class days, so the weekly applications total drops rather than
     * vanishing.
     */
    rebalanceClassDays(state) {
      const apps = state.templates.find((t) => t.id === 'applications');
      const already = state.templates.find((t) => t.id === 'prep-class-swap');
      if (!apps || already) return;
      const classDays = ['Tue', 'Wed', 'Fri', 'Sat'];
      apps.days = apps.days.filter((d) => !classDays.includes(d));
      state.templates.push({
        id: 'prep-class-swap',
        title: 'Interview prep — block 1a',
        category: 'career',
        layer: 'foreground',
        startMin: apps.startMin,
        durationMin: apps.durationMin,
        days: classDays,
        quotaKey: 'interviewPrep',
        locked: false,
      });
      if (apps.days.length === 0) {
        state.templates = state.templates.filter((t) => t.id !== 'applications');
      }
    },
    undoRebalanceClassDays(state) {
      const swap = state.templates.find((t) => t.id === 'prep-class-swap');
      if (!swap) return;
      state.templates = state.templates.filter((t) => t.id !== 'prep-class-swap');
      const apps = state.templates.find((t) => t.id === 'applications');
      if (apps) {
        apps.days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
      } else {
        state.templates.push({
          id: 'applications',
          title: 'Job applications',
          category: 'career',
          layer: 'foreground',
          startMin: swap.startMin,
          durationMin: swap.durationMin,
          days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
          quotaKey: 'applications',
          locked: false,
        });
      }
    },
  },
});

export const {
  updateTemplate,
  addTemplate,
  removeTemplate,
  setQuota,
  resetSchedule,
  replaceSchedule,
  rebalanceClassDays,
  undoRebalanceClassDays,
} = scheduleSlice.actions;

export default scheduleSlice.reducer;
