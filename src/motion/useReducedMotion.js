import { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';

const QUERY = '(prefers-reduced-motion: reduce)';

/**
 * True when the OS asks for reduced motion, or when the user has turned motion
 * off in /plan. Either one wins.
 * @returns {boolean}
 */
export function useReducedMotion() {
  const setting = useSelector((state) => state.settings.reducedMotion);
  const [system, setSystem] = useState(
    () => typeof window !== 'undefined' && window.matchMedia(QUERY).matches
  );

  useEffect(() => {
    const mq = window.matchMedia(QUERY);
    const onChange = (event) => setSystem(event.matches);
    mq.addEventListener('change', onChange);
    setSystem(mq.matches);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const reduced = system || setting;

  useEffect(() => {
    document.documentElement.dataset.reducedMotion = reduced ? 'true' : 'false';
  }, [reduced]);

  return reduced;
}
