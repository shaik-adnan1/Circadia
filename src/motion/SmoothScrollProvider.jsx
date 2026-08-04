import { useEffect, useMemo, useState } from 'react';
import PropTypes from 'prop-types';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { MotionContext } from './motionContext.js';
import { useReducedMotion } from './useReducedMotion.js';

gsap.registerPlugin(ScrollTrigger);
gsap.ticker.lagSmoothing(0);

/**
 * Lenis drives the window scroller (not a transformed wrapper) so the Now Bar
 * can stay `position: sticky` and anchor links keep working. It reports every
 * scroll to ScrollTrigger, and gsap.ticker — not requestAnimationFrame — is
 * what advances it, so the two never run on different frames.
 */
export default function SmoothScrollProvider({ children }) {
  const reduced = useReducedMotion();
  const [lenis, setLenis] = useState(null);

  useEffect(() => {
    if (reduced) {
      setLenis(null);
      return undefined;
    }

    const instance = new Lenis({
      duration: 1.05,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
      syncTouch: false,
      touchMultiplier: 1.6,
    });

    const onScroll = () => ScrollTrigger.update();
    instance.on('scroll', onScroll);

    const raf = (time) => instance.raf(time * 1000);
    gsap.ticker.add(raf);

    setLenis(instance);

    return () => {
      gsap.ticker.remove(raf);
      instance.off('scroll', onScroll);
      instance.destroy();
      setLenis(null);
    };
  }, [reduced]);

  useEffect(
    () => () => {
      // App teardown: nothing GSAP owns may outlive the tree.
      ScrollTrigger.killAll();
      gsap.globalTimeline.clear();
    },
    []
  );

  const value = useMemo(() => ({ reduced, lenis }), [reduced, lenis]);

  return <MotionContext.Provider value={value}>{children}</MotionContext.Provider>;
}

SmoothScrollProvider.propTypes = {
  children: PropTypes.node,
};
