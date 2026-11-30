import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Returns a debounced copy of `value` after `delayMs` of inactivity.
 * Empty strings resolve immediately so clearing a search input feels instant.
 */
export function useDebouncedValue(value, delayMs = 220) {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    if (value === '') {
      setDebounced('');
      return undefined;
    }
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);

  return debounced;
}

/**
 * Returns a debounced callback and cancels any pending invocation on unmount.
 */
export function useDebouncedCallback(fn, delayMs = 200) {
  const fnRef = useRef(fn);
  const timerRef = useRef(null);
  fnRef.current = fn;

  useEffect(() => () => clearTimeout(timerRef.current), []);

  return useCallback((...args) => {
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => fnRef.current(...args), delayMs);
  }, [delayMs]);
}

/**
 * Throttles high-frequency callbacks (such as pointermove) to at most once per animation frame.
 */
export function useRafThrottle(fn) {
  const fnRef = useRef(fn);
  const frameRef = useRef(null);
  const latestArgsRef = useRef(null);
  fnRef.current = fn;

  const cancel = useCallback(() => {
    if (frameRef.current !== null) {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    }
    latestArgsRef.current = null;
  }, []);

  useEffect(() => cancel, [cancel]);

  const throttled = useCallback((...args) => {
    latestArgsRef.current = args;
    if (frameRef.current !== null) return;
    frameRef.current = requestAnimationFrame(() => {
      frameRef.current = null;
      const callArgs = latestArgsRef.current;
      latestArgsRef.current = null;
      if (callArgs) fnRef.current(...callArgs);
    });
  }, []);

  return [throttled, cancel];
}
