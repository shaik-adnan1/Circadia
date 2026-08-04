import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { playCue, unlockAudio } from '../lib/audio.js';
import { selectActiveBlock, selectCurrentBlock } from '../store/selectors.js';
import { completeBlock, pauseBlock, startBlock } from '../store/todaySlice.js';

const isTypingTarget = (target) => {
  if (!target) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
};

/**
 * Space start/pause, D done, N new todo, / search. Ignored while typing, and
 * never swallows a modified key combination.
 *
 * @param {{onOpenSearch: () => void}} handlers
 */
export function useKeyboardShortcuts({ onOpenSearch }) {
  const dispatch = useDispatch();
  const active = useSelector(selectActiveBlock);
  const current = useSelector(selectCurrentBlock);

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (isTypingTarget(event.target)) return;

      const block = active || current;
      const nowIso = () => new Date().toISOString();

      if (event.code === 'Space') {
        if (!block) return;
        event.preventDefault();
        unlockAudio();
        if (active) dispatch(pauseBlock(active.id, nowIso()));
        else dispatch(startBlock(block.id, nowIso()));
        return;
      }

      const key = event.key.toLowerCase();

      if (key === 'd') {
        if (!block) return;
        event.preventDefault();
        playCue('complete');
        dispatch(completeBlock(block.id, nowIso()));
        return;
      }

      if (key === 'n') {
        event.preventDefault();
        window.dispatchEvent(new CustomEvent('circadia:new-todo'));
        return;
      }

      if (key === '/') {
        event.preventDefault();
        onOpenSearch();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [dispatch, active, current, onOpenSearch]);
}
