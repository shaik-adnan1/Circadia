import { createSlice, nanoid } from '@reduxjs/toolkit';

/** Normalised. Nothing in this app should ever `.find()` a todo on render. */
const initialState = {
  byId: {},
  allIds: [],
};

const todosSlice = createSlice({
  name: 'todos',
  initialState,
  reducers: {
    addTodo: {
      reducer(state, action) {
        const todo = action.payload;
        state.byId[todo.id] = todo;
        state.allIds.unshift(todo.id);
      },
      /**
       * @param {{title: string, category: string, estMin: number, priority: string,
       *          pinnedBlockId?: string|null, createdOn: string}} input
       */
      prepare: (input) => ({
        payload: {
          id: nanoid(10),
          title: input.title.trim().slice(0, 200),
          category: input.category || 'career',
          estMin: Math.min(600, Math.max(5, Math.round(input.estMin || 30))),
          priority: input.priority || 'should',
          pinnedBlockId: input.pinnedBlockId || null,
          done: false,
          createdOn: input.createdOn,
          rolledCount: 0,
        },
      }),
    },

    updateTodo: {
      reducer(state, action) {
        const { id, patch } = action.payload;
        const todo = state.byId[id];
        if (!todo) return;
        Object.assign(todo, patch);
        todo.estMin = Math.min(600, Math.max(5, Math.round(todo.estMin)));
      },
      prepare: (id, patch) => ({ payload: { id, patch } }),
    },

    toggleTodo(state, action) {
      const todo = state.byId[action.payload];
      if (todo) todo.done = !todo.done;
    },

    removeTodo(state, action) {
      delete state.byId[action.payload];
      state.allIds = state.allIds.filter((id) => id !== action.payload);
    },

    /**
     * Unfinished `must` todos follow you into the next day and carry a visible
     * count of how many times they have done so.
     */
    rollOver: {
      reducer(state, action) {
        const { toDate, ids } = action.payload;
        for (const id of ids) {
          const todo = state.byId[id];
          if (!todo || todo.done) continue;
          todo.createdOn = toDate;
          todo.rolledCount += 1;
          todo.pinnedBlockId = null;
        }
      },
      prepare: (toDate, ids) => ({ payload: { toDate, ids } }),
    },

    replaceTodos(state, action) {
      state.byId = action.payload.byId;
      state.allIds = action.payload.allIds;
    },
  },
});

export const {
  addTodo,
  updateTodo,
  toggleTodo,
  removeTodo,
  rollOver,
  replaceTodos,
} = todosSlice.actions;

export default todosSlice.reducer;
