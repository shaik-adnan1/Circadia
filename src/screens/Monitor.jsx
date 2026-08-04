import { useEffect, useRef } from 'react';
import PropTypes from 'prop-types';
import { useSelector } from 'react-redux';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import ConsistencyField from '../monitor/ConsistencyField.jsx';
import DayDial from '../monitor/DayDial.jsx';
import HeadlineStats from '../monitor/HeadlineStats.jsx';
import LoadBraid from '../monitor/LoadBraid.jsx';
import SleepDebtLedger from '../monitor/SleepDebtLedger.jsx';
import { dateLabel } from '../lib/time.js';
import { useMotion } from '../motion/motionContext.js';
import { selectLogicalDate, selectStreaks } from '../store/selectors.js';

gsap.registerPlugin(ScrollTrigger);

/**
 * @param {{title: string, blurb: string, children: import('react').ReactNode}} props
 */
function Section({ title, blurb, children }) {
  return (
    <section className="border-t border-hairline pt-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 className="display text-[22px] sm:text-[26px]">{title}</h2>
        <p className="max-w-[420px] text-[12px] leading-snug text-slate">{blurb}</p>
      </div>
      <div className="mt-6">{children}</div>
    </section>
  );
}

Section.propTypes = {
  title: PropTypes.string.isRequired,
  blurb: PropTypes.string.isRequired,
  children: PropTypes.node,
};

export default function Monitor() {
  const logicalDate = useSelector(selectLogicalDate);
  const streaks = useSelector(selectStreaks);
  const { reduced } = useMotion();
  const rootRef = useRef(null);
  const headerRef = useRef(null);

  // Parallax lives on this header and nowhere else in the app.
  useEffect(() => {
    if (reduced || !headerRef.current || !rootRef.current) return undefined;
    const ctx = gsap.context(() => {
      gsap.to(headerRef.current, {
        yPercent: 26,
        opacity: 0.35,
        ease: 'none',
        scrollTrigger: {
          trigger: headerRef.current,
          start: 'top top',
          end: 'bottom top',
          scrub: true,
        },
      });
    }, rootRef);
    return () => ctx.revert();
  }, [reduced]);

  return (
    <div ref={rootRef} className="mx-auto max-w-[1100px] px-3 pb-24 pt-6 sm:px-6">
      <header ref={headerRef} className="pb-8">
        <h1 className="screen-title">The Monitor</h1>
        <p className="mono mt-2 text-[12px] text-slate">
          {dateLabel(logicalDate)} · everything the day actually did, not what it intended
        </p>
      </header>

      <div className="space-y-12">
        <HeadlineStats />

        <Section
          title="The Day Dial"
          blurb="Twenty-four hours as one ring, 05:30 at the top running clockwise. Position is real clock time, thickness is category weight, colour is time of day."
        >
          <DayDial />
        </Section>

        <Section
          title="Sleep Debt Ledger"
          blurb="Thirty days against a 6h target. The target is a weekly average by design — class days give 5h 30m, non-class days 6h 30m."
        >
          <SleepDebtLedger />
        </Section>

        <Section
          title="Consistency Field"
          blurb="A year of days. Height is hours logged, colour is how much of the plan you kept. Two variables, one field."
        >
          <ConsistencyField />
        </Section>

        <Section
          title="Load Braid"
          blurb="Fourteen days of balance between career, work and self. Bands widen with hours and weave over and under each other."
        >
          <LoadBraid />
        </Section>

        <Section
          title="Streaks"
          blurb="A streak breaks on a miss, never on a partial. A half-done day is still a day you turned up."
        >
          <ul className="grid grid-cols-2 gap-x-8 gap-y-5 sm:grid-cols-3 lg:grid-cols-5">
            {streaks.map((streak) => (
              <li key={streak.key}>
                <p className="label">{streak.label}</p>
                <p className="display mt-1 text-[34px] leading-none">
                  <span className="mono tabular-nums">{streak.days}</span>
                  <span className="text-slate"> d</span>
                </p>
              </li>
            ))}
          </ul>
        </Section>
      </div>
    </div>
  );
}
