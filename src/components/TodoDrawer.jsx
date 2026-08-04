import { useEffect, useMemo, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useToast } from '../app/toastContext.js';
import { categoryColor } from '../lib/colors.js';
import { fmtDuration } from '../lib/time.js';
import { CATEGORIES, CATEGORY_LABELS, PRIORITIES } from '../models/types.js';
import {
  selectBlocks,
  selectLogicalDate,
  selectTodayTodos,
  selectTodoPlacement,
} from '../store/selectors.js';
import { runAutoFit } from '../store/thunks.js';
import { addTodo, removeTodo, toggleTodo, updateTodo } from '../store/todosSlice.js';
import { attachTodo, detachTodo } from '../store/todaySlice.js';

const PRIORITY_COLOR = {
  must: 'var(--rust)',
  should: 'var(--amber)',
  could: 'var(--slate)',
};

/**
 * The flexible layer. The schedule is the skeleton; this is the muscle.
 */
export default function TodoDrawer() {
  const dispatch = useDispatch();
  const { push } = useToast();
  const todos = useSelector(selectTodayTodos);
  const placement = useSelector(selectTodoPlacement);
  const blocks = useSelector(selectBlocks);
  const logicalDate = useSelector(selectLogicalDate);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('career');
  const [estMin, setEstMin] = useState(30);
  const [priority, setPriority] = useState('should');
  const [pinnedBlockId, setPinnedBlockId] = useState('');
  const inputRef = useRef(null);

  // `N` anywhere in the app lands here.
  useEffect(() => {
    const onFocusRequest = () => inputRef.current?.focus();
    window.addEventListener('circadia:new-todo', onFocusRequest);
    return () => window.removeEventListener('circadia:new-todo', onFocusRequest);
  }, []);

  const blockOptions = useMemo(
    () => blocks.filter((b) => b.category !== 'sleep'),
    [blocks]
  );
  const blocksById = useMemo(() => new Map(blocks.map((b) => [b.id, b])), [blocks]);

  const open = todos.filter((t) => !t.done);
  const done = todos.filter((t) => t.done);
  const openMin = open.reduce((sum, t) => sum + t.estMin, 0);

  const submit = (event) => {
    event.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) return;
    dispatch(
      addTodo({
        title: trimmed,
        category,
        estMin: Number(estMin) || 30,
        priority,
        pinnedBlockId: pinnedBlockId || null,
        createdOn: logicalDate,
      })
    );
    setTitle('');
    setPinnedBlockId('');
  };

  const fit = () => {
    const result = dispatch(runAutoFit());
    push({
      title: result.unplaced.length === 0 ? 'Todos placed.' : 'Some todos did not fit.',
      body: result.message,
      tone: result.unplaced.length === 0 ? 'success' : 'warn',
      ttl: result.unplaced.length === 0 ? 5000 : 10000,
    });
  };

  return (
    <section aria-label="Todos" className="flex h-full flex-col">
      <div className="flex items-baseline justify-between gap-3 border-b border-hairline pb-2">
        <h2 className="display text-[19px]">Todos</h2>
        <span className="mono text-[11px] text-slate">
          {open.length} open · {fmtDuration(openMin)}
        </span>
      </div>

      <form onSubmit={submit} className="mt-3 space-y-2">
        <input
          ref={inputRef}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          className="field placeholder:text-slate/60"
          placeholder="What needs doing"
          aria-label="Todo title"
        />
        <div className="grid grid-cols-2 gap-2">
          <label className="block">
            <span className="label">Category</span>
            <select
              value={category}
              onChange={(event) => setCategory(event.target.value)}
              className="field mt-1"
            >
              {CATEGORIES.filter((c) => c !== 'sleep').map((c) => (
                <option key={c} value={c}>
                  {CATEGORY_LABELS[c]}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="label">Priority</span>
            <select
              value={priority}
              onChange={(event) => setPriority(event.target.value)}
              className="field mt-1"
            >
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="label">Estimate (min)</span>
            <input
              type="number"
              min="5"
              max="600"
              step="5"
              value={estMin}
              onChange={(event) => setEstMin(event.target.value)}
              className="field mono mt-1"
            />
          </label>
          <label className="block">
            <span className="label">Pin to block</span>
            <select
              value={pinnedBlockId}
              onChange={(event) => setPinnedBlockId(event.target.value)}
              className="field mt-1"
            >
              <option value="">none</option>
              {blockOptions.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.title}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="flex gap-2">
          <button type="submit" className="btn btn-sm btn-primary flex-1">
            Add
          </button>
          <button type="button" className="btn btn-sm flex-1" onClick={fit}>
            Fit my todos
          </button>
        </div>
      </form>

      <div className="mt-4 min-h-0 flex-1 overflow-y-auto pr-1">
        {open.length === 0 && done.length === 0 ? (
          <p className="text-[13px] leading-relaxed text-slate">
            Nothing here. Add what has to happen today, then press &ldquo;Fit my todos&rdquo; to
            drop it into the gaps in the schedule.
          </p>
        ) : null}

        <ul className="space-y-1.5">
          {open.map((todo) => {
            const blockId = placement[todo.id];
            const block = blockId ? blocksById.get(blockId) : null;
            return (
              <li
                key={todo.id}
                className="group bg-ink-2/50 px-2.5 py-2"
                style={{ boxShadow: `inset 2px 0 0 0 ${categoryColor(todo.category)}` }}
              >
                <div className="flex items-start gap-2">
                  <input
                    id={`drawer-${todo.id}`}
                    type="checkbox"
                    checked={todo.done}
                    onChange={() => dispatch(toggleTodo(todo.id))}
                    className="mt-[3px] h-3.5 w-3.5 shrink-0 accent-[var(--teal)]"
                  />
                  <div className="min-w-0 flex-1">
                    <label
                      htmlFor={`drawer-${todo.id}`}
                      className="block text-[13px] leading-snug text-bone"
                    >
                      {todo.title}
                    </label>
                    <div className="mono mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] text-slate">
                      <span style={{ color: PRIORITY_COLOR[todo.priority] }}>{todo.priority}</span>
                      <span aria-hidden="true">·</span>
                      <span>{todo.estMin}m</span>
                      {todo.rolledCount > 0 ? (
                        <>
                          <span aria-hidden="true">·</span>
                          <span style={{ color: 'var(--rust)' }}>
                            rolled {todo.rolledCount}×
                          </span>
                        </>
                      ) : null}
                      {block ? (
                        <>
                          <span aria-hidden="true">·</span>
                          <span style={{ color: 'var(--bone)' }}>in {block.title}</span>
                        </>
                      ) : (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>unplaced</span>
                        </>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="mono px-1 text-[12px] leading-none text-slate opacity-0 transition-opacity hover:text-rust focus-visible:opacity-100 group-hover:opacity-100"
                    onClick={() => dispatch(removeTodo(todo.id))}
                    aria-label={`Delete ${todo.title}`}
                  >
                    ×
                  </button>
                </div>

                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  <select
                    value={placement[todo.id] || ''}
                    onChange={(event) => {
                      const value = event.target.value;
                      if (value) dispatch(attachTodo(value, todo.id));
                      else dispatch(detachTodo(todo.id));
                      dispatch(updateTodo(todo.id, { pinnedBlockId: value || null }));
                    }}
                    className="field mono h-6 w-full max-w-[220px] px-1.5 text-[11px]"
                    aria-label={`Move ${todo.title} to a block`}
                  >
                    <option value="">unplaced</option>
                    {blockOptions.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.title}
                      </option>
                    ))}
                  </select>
                </div>
              </li>
            );
          })}
        </ul>

        {done.length > 0 ? (
          <>
            <p className="label mt-4">Done today</p>
            <ul className="mt-1.5 space-y-1">
              {done.map((todo) => (
                <li key={todo.id} className="flex items-center gap-2 px-2.5">
                  <input
                    id={`drawer-done-${todo.id}`}
                    type="checkbox"
                    checked
                    onChange={() => dispatch(toggleTodo(todo.id))}
                    className="h-3.5 w-3.5 shrink-0 accent-[var(--teal)]"
                  />
                  <label
                    htmlFor={`drawer-done-${todo.id}`}
                    className="min-w-0 flex-1 truncate text-[12px] text-slate line-through"
                  >
                    {todo.title}
                  </label>
                </li>
              ))}
            </ul>
          </>
        ) : null}
      </div>
    </section>
  );
}
