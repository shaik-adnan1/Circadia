import { createSlice } from '@reduxjs/toolkit';
import { backgroundAtMinute, cascadeShift, settleStatus, sortBlocks } from '../lib/schedule.js';
import { getLogicalDay, instantToMinute } from '../lib/time.js';
import { PRAYERS } from '../models/types.js';

/**
 * How long a gap in tick history we are willing to credit as real time. A page
 * refresh loses a few seconds; a closed laptop loses hours. Anything past this
 * grace window is treated as time the app was not watching, and is not logged.
 */
export const TICK_GRACE_MS = 90_000;

const emptyNamaz = () => Object.fromEntries(PRAYERS.map((p) => [p, false]));

const initialState = {
  logicalDate: getLogicalDay(),
  blocks: [],
  activeBlockId: null,
  backgroundWindow: { loggedMin: 0, runningSince: null, paused: false },
  namaz: emptyNamaz(),
  lastTickAt: null,
};

/**
 * Move accrued time from `runningSince` up to `untilMs` into `loggedMin`.
 * @param {{loggedMin: number, runningSince: string|null}} target
 * @param {number} untilMs
 * @param {string} untilIso
 */
function accrue(target, untilMs, untilIso) {
  if (!target.runningSince) return;
  const startedMs = Date.parse(target.runningSince);
  if (!Number.isFinite(startedMs)) {
    target.runningSince = untilIso;
    return;
  }
  const delta = (untilMs - startedMs) / 60000;
  if (delta > 0) target.loggedMin += delta;
  target.runningSince = untilIso;
}

/** Stop a block accruing, banking whatever it earned. */
function stopBlock(block, nowMs, nowIso) {
  accrue(block, nowMs, nowIso);
  block.runningSince = null;
}

/**
 * Bring the background window into line with the rest of the state: it runs
 * when the clock is inside the window, nothing is paused, and no foreground
 * block is claiming the time — office work is what fills the gaps.
 *
 * Every reducer that can change any of those three things calls this, not just
 * `tick`. Leaving it to the tick alone loses up to fifteen seconds every time
 * a block is finished, and those add up over an eight-hour window.
 */
function syncBackground(state, nowMs, nowIso) {
  const nowMin = instantToMinute(state.logicalDate, nowIso);
  const active = state.activeBlockId
    ? state.blocks.find((b) => b.id === state.activeBlockId)
    : null;
  const window = backgroundAtMinute(state.blocks, nowMin);
  const shouldRun = Boolean(window) && !state.backgroundWindow.paused && !active;

  if (shouldRun) {
    if (!state.backgroundWindow.runningSince) state.backgroundWindow.runningSince = nowIso;
    else accrue(state.backgroundWindow, nowMs, nowIso);
  } else if (state.backgroundWindow.runningSince) {
    accrue(state.backgroundWindow, nowMs, nowIso);
    state.backgroundWindow.runningSince = null;
  }
}

const todaySlice = createSlice({
  name: 'today',
  initialState,
  reducers: {
    /** Replace the day wholesale. Used at 05:30 rollover and on first load. */
    initDay: {
      reducer(state, action) {
        const { logicalDate, blocks, nowIso } = action.payload;
        state.logicalDate = logicalDate;
        state.blocks = blocks;
        state.activeBlockId = null;
        state.backgroundWindow = { loggedMin: 0, runningSince: null, paused: false };
        state.namaz = emptyNamaz();
        state.lastTickAt = nowIso;
      },
      prepare: (logicalDate, blocks, nowIso) => ({
        payload: { logicalDate, blocks, nowIso },
      }),
    },

    /**
     * The only clock in the app. Accrues running time, settles statuses that
     * have run out of road, and keeps the background window in step.
     */
    tick(state, action) {
      const nowIso = action.payload;
      const nowMs = Date.parse(nowIso);
      if (!Number.isFinite(nowMs)) return;
      const nowMin = instantToMinute(state.logicalDate, nowIso);

      for (const block of state.blocks) {
        if (block.runningSince) accrue(block, nowMs, nowIso);
      }

      syncBackground(state, nowMs, nowIso);

      for (const block of state.blocks) {
        if (block.layer !== 'foreground') continue;
        const next = settleStatus(block, nowMin);
        if (next !== block.status) block.status = next;
      }

      state.lastTickAt = nowIso;
    },

    /**
     * After rehydration the persisted day is stale by however long the tab was
     * shut. Credit only up to the grace window past the last tick, then resume
     * from now, so a refresh mid-block is seamless and a closed laptop is not
     * counted as work.
     */
    reconcile(state, action) {
      const nowIso = action.payload;
      const nowMs = Date.parse(nowIso);
      const lastMs = state.lastTickAt ? Date.parse(state.lastTickAt) : nowMs;
      const creditUntilMs = Math.min(nowMs, (Number.isFinite(lastMs) ? lastMs : nowMs) + TICK_GRACE_MS);
      const creditUntilIso = new Date(creditUntilMs).toISOString();

      for (const block of state.blocks) {
        if (!block.runningSince) continue;
        accrue(block, creditUntilMs, creditUntilIso);
        if (block.status === 'active') {
          block.runningSince = nowIso;
          state.activeBlockId = block.id;
        } else {
          block.runningSince = null;
        }
      }

      if (state.backgroundWindow.runningSince) {
        accrue(state.backgroundWindow, creditUntilMs, creditUntilIso);
        state.backgroundWindow.runningSince = null;
      }
      syncBackground(state, nowMs, nowIso);
      state.lastTickAt = nowIso;
    },

    startBlock: {
      reducer(state, action) {
        const { id, nowIso } = action.payload;
        const nowMs = Date.parse(nowIso);
        const target = state.blocks.find((b) => b.id === id);
        if (!target) return;

        for (const block of state.blocks) {
          if (block.id !== id && block.runningSince) {
            stopBlock(block, nowMs, nowIso);
            if (block.status === 'active') block.status = 'pending';
          }
        }
        if (!target.actualStart) target.actualStart = nowIso;
        target.actualEnd = null;
        target.runningSince = nowIso;
        target.status = 'active';
        state.activeBlockId = id;
        syncBackground(state, nowMs, nowIso);
        state.lastTickAt = nowIso;
      },
      prepare: (id, nowIso) => ({ payload: { id, nowIso } }),
    },

    pauseBlock: {
      reducer(state, action) {
        const { id, nowIso } = action.payload;
        const nowMs = Date.parse(nowIso);
        const target = state.blocks.find((b) => b.id === id);
        if (!target) return;
        stopBlock(target, nowMs, nowIso);
        target.status = 'pending';
        if (state.activeBlockId === id) state.activeBlockId = null;
        syncBackground(state, nowMs, nowIso);
        state.lastTickAt = nowIso;
      },
      prepare: (id, nowIso) => ({ payload: { id, nowIso } }),
    },

    completeBlock: {
      reducer(state, action) {
        const { id, nowIso } = action.payload;
        const nowMs = Date.parse(nowIso);
        const target = state.blocks.find((b) => b.id === id);
        if (!target) return;
        stopBlock(target, nowMs, nowIso);
        // Marking a block done without ever starting it still means you did it.
        if (target.loggedMin <= 0) target.loggedMin = target.durationMin;
        if (!target.actualStart) target.actualStart = target.plannedStart;
        target.actualEnd = nowIso;
        target.status = 'done';
        if (state.activeBlockId === id) state.activeBlockId = null;
        syncBackground(state, nowMs, nowIso);
        state.lastTickAt = nowIso;
      },
      prepare: (id, nowIso) => ({ payload: { id, nowIso } }),
    },

    skipBlock: {
      reducer(state, action) {
        const { id, nowIso } = action.payload;
        const nowMs = Date.parse(nowIso);
        const target = state.blocks.find((b) => b.id === id);
        if (!target) return;
        stopBlock(target, nowMs, nowIso);
        target.status = 'skipped';
        target.actualEnd = nowIso;
        if (state.activeBlockId === id) state.activeBlockId = null;
        syncBackground(state, nowMs, nowIso);
        state.lastTickAt = nowIso;
      },
      prepare: (id, nowIso) => ({ payload: { id, nowIso } }),
    },

    /** +15 min, with the knock-on applied to everything movable behind it. */
    extendBlock: {
      reducer(state, action) {
        const { id, minutes } = action.payload;
        const result = cascadeShift(state.blocks, id, minutes);
        state.blocks = result.blocks;
      },
      prepare: (id, minutes = 15) => ({ payload: { id, minutes } }),
    },

    setBlockNote: {
      reducer(state, action) {
        const { id, note } = action.payload;
        const target = state.blocks.find((b) => b.id === id);
        if (target) target.note = note.slice(0, 2000);
      },
      prepare: (id, note) => ({ payload: { id, note } }),
    },

    toggleNamaz(state, action) {
      const key = action.payload;
      state.namaz[key] = !state.namaz[key];
    },

    setBackgroundPaused: {
      reducer(state, action) {
        const { paused, nowIso } = action.payload;
        state.backgroundWindow.paused = paused;
        syncBackground(state, Date.parse(nowIso), nowIso);
      },
      prepare: (paused, nowIso) => ({ payload: { paused, nowIso } }),
    },

    attachTodo: {
      reducer(state, action) {
        const { blockId, todoId } = action.payload;
        for (const block of state.blocks) {
          block.todoIds = block.todoIds.filter((t) => t !== todoId);
        }
        const target = state.blocks.find((b) => b.id === blockId);
        if (target && !target.todoIds.includes(todoId)) target.todoIds.push(todoId);
      },
      prepare: (blockId, todoId) => ({ payload: { blockId, todoId } }),
    },

    detachTodo(state, action) {
      for (const block of state.blocks) {
        block.todoIds = block.todoIds.filter((t) => t !== action.payload);
      }
    },

    /** Bulk assignment from the auto-fit engine. */
    applyFit(state, action) {
      const assignments = action.payload;
      for (const block of state.blocks) block.todoIds = [];
      for (const [todoId, blockId] of Object.entries(assignments)) {
        const target = state.blocks.find((b) => b.id === blockId);
        if (target) target.todoIds.push(todoId);
      }
    },

    /** Swap today's applications hour into interview prep. Today only. */
    rebalanceToday(state) {
      const apps = state.blocks.find(
        (b) => b.quotaKey === 'applications' && b.status === 'pending'
      );
      if (!apps) return;
      apps.title = 'Interview prep — swapped in';
      apps.quotaKey = 'interviewPrep';
      apps.category = 'career';
    },

    replaceBlocks(state, action) {
      state.blocks = action.payload.slice().sort(sortBlocks);
    },
  },
});

export const {
  initDay,
  tick,
  reconcile,
  startBlock,
  pauseBlock,
  completeBlock,
  skipBlock,
  extendBlock,
  setBlockNote,
  toggleNamaz,
  setBackgroundPaused,
  attachTodo,
  detachTodo,
  applyFit,
  rebalanceToday,
  replaceBlocks,
} = todaySlice.actions;

export default todaySlice.reducer;
