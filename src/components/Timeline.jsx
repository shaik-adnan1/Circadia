import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import BlockCard from './BlockCard.jsx';
import { useMediaQuery } from '../hooks/useMediaQuery.js';
import { hourMarks, layoutTimeline } from '../lib/layout.js';
import { endMin } from '../lib/schedule.js';
import { clockLabel, fmtDuration } from '../lib/time.js';
import { useMotion } from '../motion/motionContext.js';
import {
  selectActiveBlockId,
  selectBackgroundWindow,
  selectBlocks,
  selectCurrentBlock,
  selectNowMin,
  selectTodosById,
} from '../store/selectors.js';

const MIN_HEIGHT = 46;
const GAP = 2;
const RAIL_W = 44;
const RIBBON_W = 10;

/**
 * The main scroll surface. Two lanes: a thin continuous ribbon on the left for
 * the background office window, and the foreground blocks beside it. A block
 * that is foreground-active while inside the window is marked as layered.
 */
export default function Timeline() {
  const blocks = useSelector(selectBlocks);
  const nowMin = useSelector(selectNowMin);
  const activeId = useSelector(selectActiveBlockId);
  const current = useSelector(selectCurrentBlock);
  const todosById = useSelector(selectTodosById);
  const backgroundWindow = useSelector(selectBackgroundWindow);
  const { reduced, lenis } = useMotion();

  const compact = useMediaQuery('(max-width: 640px)');
  const minPx = compact ? 1.05 : 1.35;

  const [expandedId, setExpandedId] = useState(null);
  const [expandedHeight, setExpandedHeight] = useState(0);
  const rootRef = useRef(null);
  const nowLineRef = useRef(null);
  const didAutoScroll = useRef(false);

  const toggleExpanded = useCallback((id) => {
    setExpandedHeight(0);
    setExpandedId((current) => (current === id ? null : id));
  }, []);

  // The expanded card measures itself and reports back; the layout then makes
  // room for it instead of letting the next block sit on top of its controls.
  const handleMeasure = useCallback((id, measured) => {
    setExpandedHeight((prev) => (Math.abs(prev - measured) > 1 ? measured : prev));
  }, []);

  const layout = useMemo(
    () =>
      layoutTimeline(blocks, {
        minPx,
        minHeight: MIN_HEIGHT,
        gap: GAP,
        expandedId,
        expandedHeight,
      }),
    [blocks, minPx, expandedId, expandedHeight]
  );
  const { rows, totalHeight, minuteToY } = layout;

  const backgroundBlock = useMemo(() => blocks.find((b) => b.layer === 'background'), [blocks]);

  const nowY = minuteToY(nowMin);

  // The now-line is tweened, never re-rendered into a new position, so it
  // glides rather than stepping every fifteen seconds.
  useEffect(() => {
    const el = nowLineRef.current;
    if (!el) return undefined;
    if (reduced) {
      gsap.set(el, { y: nowY });
      return undefined;
    }
    const tween = gsap.to(el, { y: nowY, duration: 1.1, ease: 'none', overwrite: 'auto' });
    return () => tween.kill();
  }, [nowY, reduced]);

  // Land on the current time, once, on first paint. Waits for Lenis to exist
  // so the jump is not handed to the native smooth scroller and then fought
  // over by the one that actually owns the page.
  useLayoutEffect(() => {
    if (didAutoScroll.current || rows.length === 0 || !rootRef.current) return;
    if (!reduced && !lenis) return;
    didAutoScroll.current = true;
    const rect = rootRef.current.getBoundingClientRect();
    const absoluteTop = rect.top + window.scrollY;
    const target = Math.max(0, absoluteTop + nowY - window.innerHeight * 0.34);
    const jump = () => {
      if (lenis && !reduced) lenis.scrollTo(target, { duration: 1.1 });
      else window.scrollTo({ top: target, behavior: reduced ? 'auto' : 'smooth' });
    };
    const frame = window.requestAnimationFrame(jump);
    return () => window.cancelAnimationFrame(frame);
  }, [rows.length, nowY, lenis, reduced]);

  // A card you just opened is no use tucked under the Now Bar. If its header
  // is behind the sticky chrome, lift it clear — but only then, so opening a
  // card in the middle of the screen does not move the page under you.
  useEffect(() => {
    if (!expandedId || !rootRef.current) return undefined;
    const frame = window.requestAnimationFrame(() => {
      const card = Array.from(rootRef.current?.querySelectorAll('[data-block-card]') || []).find(
        (node) => node.dataset.blockId === expandedId
      );
      if (!card) return;
      const floor = Array.from(document.querySelectorAll('[data-sticky-chrome]')).reduce(
        (lowest, node) => Math.max(lowest, node.getBoundingClientRect().bottom),
        0
      );
      const rect = card.getBoundingClientRect();
      if (rect.top >= floor + 8) return;
      const target = Math.max(0, window.scrollY + rect.top - floor - 12);
      if (lenis && !reduced) lenis.scrollTo(target, { duration: 0.45 });
      else window.scrollTo({ top: target, behavior: reduced ? 'auto' : 'smooth' });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [expandedId, lenis, reduced]);

  // Cards rise as they enter. Batched so a 24-block day is one animation, not
  // twenty-four competing ScrollTriggers.
  //
  // `from`, never `to`. A card is visible until the moment its trigger fires,
  // which means a measurement that lands wrong — mid auto-scroll, a late font,
  // a resize — costs you an animation, not the block. Content is never allowed
  // to depend on an animation running.
  useEffect(() => {
    if (reduced || !rootRef.current) return undefined;
    const ctx = gsap.context(() => {
      const cards = gsap.utils.toArray('[data-block-card]');
      ScrollTrigger.batch(cards, {
        start: 'top 92%',
        once: true,
        onEnter: (batch) =>
          gsap.from(batch, {
            opacity: 0,
            y: 24,
            duration: 0.5,
            stagger: 0.04,
            ease: 'power2.out',
            overwrite: true,
            immediateRender: false,
          }),
      });
      ScrollTrigger.refresh();
    }, rootRef);
    return () => ctx.revert();
  }, [reduced, rows.length]);

  const marks = hourMarks();

  return (
    <div ref={rootRef} className="relative" style={{ height: `${totalHeight}px` }}>
      {/* hour rail */}
      <div className="absolute inset-y-0 left-0" style={{ width: `${RAIL_W}px` }}>
        {marks.map((min) => (
          <div
            key={min}
            className="absolute left-0 right-0"
            style={{ top: `${minuteToY(min)}px` }}
          >
            <span className="mono block -translate-y-1/2 text-[10px] leading-none text-slate/70">
              {clockLabel(min)}
            </span>
          </div>
        ))}
      </div>

      {/* hour hairlines */}
      <div
        className="pointer-events-none absolute inset-y-0 right-0"
        style={{ left: `${RAIL_W}px` }}
        aria-hidden="true"
      >
        {marks.map((min) => (
          <div
            key={min}
            className="absolute left-0 right-0 border-t border-hairline"
            style={{ top: `${minuteToY(min)}px` }}
          />
        ))}
      </div>

      {/* background window lane */}
      {backgroundBlock ? (
        <div
          className="absolute"
          style={{
            left: `${RAIL_W}px`,
            width: `${RIBBON_W}px`,
            top: `${minuteToY(backgroundBlock.startMin)}px`,
            height: `${minuteToY(endMin(backgroundBlock)) - minuteToY(backgroundBlock.startMin)}px`,
          }}
          title={`Office work window · ${fmtDuration(backgroundWindow.loggedMin)} logged`}
        >
          <div
            className="h-full w-full"
            style={{
              background:
                'linear-gradient(180deg, rgba(74,58,122,0.85), rgba(74,58,122,0.35))',
              boxShadow: 'inset 0 0 0 1px rgba(232,227,214,0.08)',
            }}
          />
          <span className="mono absolute -left-[1px] top-1 w-[8px] rotate-180 text-[9px] uppercase leading-none tracking-[0.2em] text-bone/80 [writing-mode:vertical-rl]">
            office
          </span>
        </div>
      ) : null}

      {/* foreground blocks */}
      <div className="absolute inset-y-0 right-0" style={{ left: `${RAIL_W + RIBBON_W + 8}px` }}>
        {rows.map(({ block, top, height }) => {
          const layered =
            Boolean(backgroundBlock) &&
            block.startMin >= backgroundBlock.startMin &&
            block.startMin < endMin(backgroundBlock);
          return (
            <BlockCard
              key={block.id}
              block={block}
              top={top}
              height={height}
              isPast={endMin(block) <= nowMin}
              isNow={current ? current.id === block.id : false}
              isActive={activeId === block.id}
              layered={layered}
              expanded={expandedId === block.id}
              onToggle={() => toggleExpanded(block.id)}
              onMeasure={handleMeasure}
              todos={block.todoIds.map((id) => todosById[id]).filter(Boolean)}
            />
          );
        })}
      </div>

      {/* the live now line */}
      <div
        ref={nowLineRef}
        className="pointer-events-none absolute left-0 right-0 top-0 z-20"
        style={{ transform: `translateY(${nowY}px)`, willChange: 'transform' }}
        aria-hidden="true"
      >
        <div className="relative">
          <div
            className="h-px w-full"
            style={{
              background: 'var(--amber)',
              boxShadow: '0 0 10px rgba(226,163,60,0.65)',
            }}
          />
          <span
            className="mono absolute -top-[7px] right-0 bg-ink px-1 text-[10px] leading-none"
            style={{ color: 'var(--amber)' }}
          >
            {clockLabel(nowMin)}
          </span>
        </div>
      </div>
    </div>
  );
}
