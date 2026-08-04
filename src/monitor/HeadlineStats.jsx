import { useEffect, useRef } from 'react';
import PropTypes from 'prop-types';
import { useSelector } from 'react-redux';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { fmtDuration } from '../lib/time.js';
import { useMotion } from '../motion/motionContext.js';
import { selectHeadlineStats, selectStreaks } from '../store/selectors.js';

gsap.registerPlugin(ScrollTrigger);

/**
 * Counts from zero to `value` once, when it scrolls into view. `format` turns
 * the running number into whatever the stat actually reads as.
 */
function CountUp({ value, format, reduced }) {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    if (reduced) {
      el.textContent = format(value);
      return undefined;
    }
    const proxy = { n: 0 };
    el.textContent = format(0);
    const ctx = gsap.context(() => {
      gsap.to(proxy, {
        n: value,
        duration: 1.1,
        ease: 'power2.out',
        snap: { n: 1 },
        onUpdate: () => {
          el.textContent = format(proxy.n);
        },
        scrollTrigger: { trigger: el, start: 'top 92%', once: true },
      });
    }, ref);
    return () => ctx.revert();
  }, [value, format, reduced]);

  return <span ref={ref} className="mono tabular-nums" />;
}

CountUp.propTypes = {
  value: PropTypes.number.isRequired,
  format: PropTypes.func.isRequired,
  reduced: PropTypes.bool,
};

const asInt = (n) => String(Math.round(n));
const asDuration = (n) => fmtDuration(n);
const asPct = (n) => `${Math.round(n)}%`;

/**
 * Oversized mono numbers, no cards. The four things worth knowing before you
 * scroll into the detail.
 */
export default function HeadlineStats() {
  const stats = useSelector(selectHeadlineStats);
  const streaks = useSelector(selectStreaks);
  const { reduced } = useMotion();

  const best = streaks.reduce(
    (top, s) => (s.days > top.days ? s : top),
    { label: 'none', days: 0 }
  );

  return (
    <div className="grid grid-cols-1 gap-x-10 gap-y-7 border-t border-hairline pt-6 sm:grid-cols-2 xl:grid-cols-4">
      <div>
        <p className="label">Blocks completed today</p>
        <p className="display mt-1.5 text-[44px] leading-none sm:text-[54px]">
          <CountUp value={stats.completed} format={asInt} reduced={reduced} />
          <span className="text-slate">/{stats.total}</span>
        </p>
      </div>

      <div>
        <p className="label">Hours logged</p>
        <p className="display mt-1.5 text-[44px] leading-none sm:text-[54px]">
          <CountUp value={stats.loggedMin} format={asDuration} reduced={reduced} />
        </p>
      </div>

      <div>
        <p className="label">Longest streak</p>
        <p className="display mt-1.5 text-[44px] leading-none sm:text-[54px]">
          <CountUp value={best.days} format={asInt} reduced={reduced} />
          <span className="text-slate"> {best.days === 1 ? 'day' : 'days'}</span>
        </p>
        <p className="mono mt-1 text-[11px] text-slate">{best.label.toLowerCase()}</p>
      </div>

      <div>
        <p className="label">Adherence</p>
        <p className="display mt-1.5 text-[44px] leading-none sm:text-[54px]">
          <CountUp value={stats.adherence} format={asPct} reduced={reduced} />
        </p>
        <p className="mono mt-1 text-[11px] text-slate">logged against planned, today</p>
      </div>
    </div>
  );
}
