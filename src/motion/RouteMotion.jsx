import { useEffect, useLayoutEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useMotion } from './motionContext.js';
import { writePref } from '../lib/uiPrefs.js';

/**
 * Two jobs on every route change: put the scroller back to the top without
 * Lenis animating there, and refresh ScrollTrigger *after* the new screen has
 * painted. Skip the second one and every trigger on the new page is measured
 * against the old page's layout.
 *
 * The first mount is deliberately exempt from the scroll reset. Lenis is
 * constructed asynchronously, so treating its arrival as a route change would
 * yank the page back to the top and cancel the Today screen's scroll to the
 * current time.
 */
export default function RouteMotion() {
  const location = useLocation();
  const { lenis } = useMotion();
  const lenisRef = useRef(lenis);
  const lastPath = useRef(location.pathname);

  useEffect(() => {
    lenisRef.current = lenis;
  }, [lenis]);

  useLayoutEffect(() => {
    if (lastPath.current === location.pathname) return;
    lastPath.current = location.pathname;
    if (lenisRef.current) lenisRef.current.scrollTo(0, { immediate: true });
    else window.scrollTo(0, 0);
  }, [location.pathname]);

  useEffect(() => {
    let frame2 = 0;
    const frame1 = window.requestAnimationFrame(() => {
      frame2 = window.requestAnimationFrame(() => ScrollTrigger.refresh());
    });
    writePref('lastRoute', location.pathname);
    return () => {
      window.cancelAnimationFrame(frame1);
      window.cancelAnimationFrame(frame2);
    };
  }, [location.pathname]);

  return null;
}
