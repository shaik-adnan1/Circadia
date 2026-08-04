import { useEffect, useMemo, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { clockLabel } from '../lib/time.js';
import { selectBlocks, selectTodayTodos } from '../store/selectors.js';
import { toggleTodo } from '../store/todosSlice.js';

const ROUTES = [
  { path: '/', label: 'Today' },
  { path: '/monitor', label: 'Monitor' },
  { path: '/plan', label: 'Plan' },
  { path: '/history', label: 'History' },
];

/**
 * `/` opens this. Blocks, todos and screens in one list — enough to get
 * anywhere without reaching for the mouse.
 */
export default function CommandPalette({ open, onClose }) {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const blocks = useSelector(selectBlocks);
  const todos = useSelector(selectTodayTodos);
  const [query, setQuery] = useState('');
  const [cursor, setCursor] = useState(0);
  const inputRef = useRef(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setCursor(0);
      const frame = window.requestAnimationFrame(() => inputRef.current?.focus());
      return () => window.cancelAnimationFrame(frame);
    }
    return undefined;
  }, [open]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const items = [
      ...ROUTES.map((route) => ({
        key: `route:${route.path}`,
        kind: 'Screen',
        label: route.label,
        hint: route.path,
        run: () => navigate(route.path),
      })),
      ...blocks
        .filter((b) => b.layer === 'foreground')
        .map((block) => ({
          key: `block:${block.id}`,
          kind: 'Block',
          label: block.title,
          hint: clockLabel(block.startMin),
          run: () => navigate(`/focus/${encodeURIComponent(block.id)}`),
        })),
      ...todos.map((todo) => ({
        key: `todo:${todo.id}`,
        kind: 'Todo',
        label: todo.title,
        hint: todo.done ? 'done' : `${todo.estMin}m · ${todo.priority}`,
        run: () => dispatch(toggleTodo(todo.id)),
      })),
    ];
    if (!q) return items.slice(0, 12);
    return items.filter((item) => item.label.toLowerCase().includes(q)).slice(0, 12);
  }, [query, blocks, todos, navigate, dispatch]);

  useEffect(() => {
    setCursor((c) => Math.min(c, Math.max(0, results.length - 1)));
  }, [results.length]);

  if (!open) return null;

  const onKeyDown = (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setCursor((c) => (c + 1) % Math.max(1, results.length));
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      setCursor((c) => (c - 1 + results.length) % Math.max(1, results.length));
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      const item = results[cursor];
      if (item) {
        item.run();
        onClose();
      }
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-start justify-center bg-ink/80 px-4 pt-[12vh] backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Search"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[520px] rounded border border-hairline bg-ink-2 shadow-[0_24px_64px_rgba(0,0,0,0.6)]">
        <input
          ref={inputRef}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={onKeyDown}
          placeholder="Search blocks, todos, screens"
          aria-label="Search"
          className="w-full border-b border-hairline bg-transparent px-3.5 py-3 text-[14px] outline-none placeholder:text-slate/70"
        />
        {results.length === 0 ? (
          <p className="px-3.5 py-3 text-[13px] text-slate">
            Nothing matches. Press Escape to close.
          </p>
        ) : (
          <ul className="max-h-[46vh] overflow-y-auto py-1">
            {results.map((item, index) => (
              <li key={item.key}>
                <button
                  type="button"
                  onMouseEnter={() => setCursor(index)}
                  onClick={() => {
                    item.run();
                    onClose();
                  }}
                  className="flex w-full items-center gap-3 px-3.5 py-2 text-left"
                  style={{ background: index === cursor ? 'var(--ink-3)' : 'transparent' }}
                >
                  <span className="mono w-[46px] shrink-0 text-[10px] uppercase tracking-[0.12em] text-slate">
                    {item.kind}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-[13px] text-bone">
                    {item.label}
                  </span>
                  <span className="mono shrink-0 text-[11px] text-slate">{item.hint}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="mono flex items-center gap-3 border-t border-hairline px-3.5 py-2 text-[10px] uppercase tracking-[0.12em] text-slate">
          <span>↑↓ move</span>
          <span>↵ open</span>
          <span>esc close</span>
        </div>
      </div>
    </div>
  );
}

CommandPalette.propTypes = {
  open: PropTypes.bool.isRequired,
  onClose: PropTypes.func.isRequired,
};
