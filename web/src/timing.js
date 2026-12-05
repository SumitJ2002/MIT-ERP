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
 * Leading + trailing throttle wrapper with a `.cancel()` method for bursts like clicks, scroll, or resize.
 */
export function throttle(fn, intervalMs = 200) {
  let timer = null;
  let lastRunAt = 0;
  let latestArgs = null;

  const cancel = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
    latestArgs = null;
  };

  const wrapped = (...args) => {
    const now = Date.now();
    const remaining = intervalMs - (now - lastRunAt);
    latestArgs = args;

    if (remaining <= 0 || lastRunAt === 0) {
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
      lastRunAt = now;
      latestArgs = null;
      return fn(...args);
    }

    if (timer === null) {
      timer = setTimeout(() => {
        timer = null;
        lastRunAt = Date.now();
        const queuedArgs = latestArgs;
        latestArgs = null;
        if (queuedArgs) fn(...queuedArgs);
      }, remaining);
    }
    return undefined;
  };

  wrapped.cancel = cancel;
  return wrapped;
}

/**
 * Coalesces rapid callbacks (scroll/resize/drag) into a single animation frame with `.cancel()`.
 */
export function rafSchedule(fn) {
  let frameId = null;
  let latestArgs = null;
  const schedule = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : cb => setTimeout(cb, 16);
  const unschedule = typeof cancelAnimationFrame === 'function' ? cancelAnimationFrame : clearTimeout;

  const cancel = () => {
    if (frameId !== null) {
      unschedule(frameId);
      frameId = null;
    }
    latestArgs = null;
  };

  const wrapped = (...args) => {
    latestArgs = args;
    if (frameId !== null) return;
    frameId = schedule(() => {
      frameId = null;
      const queuedArgs = latestArgs;
      latestArgs = null;
      if (queuedArgs) fn(...queuedArgs);
    });
  };

  wrapped.cancel = cancel;
  return wrapped;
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
 * Returns a leading + trailing throttled callback and cancels pending work on unmount.
 */
export function useThrottleCallback(fn, intervalMs = 200) {
  const fnRef = useRef(fn);
  const throttledRef = useRef(null);
  fnRef.current = fn;

  useEffect(() => {
    const throttled = throttle((...args) => fnRef.current(...args), intervalMs);
    throttledRef.current = throttled;
    return () => throttled.cancel();
  }, [intervalMs]);

  return useCallback((...args) => throttledRef.current?.(...args), []);
}

/**
 * Throttles high-frequency callbacks (such as pointermove) to at most once per animation frame.
 */
export function useRafThrottle(fn) {
  const fnRef = useRef(fn);
  const schedulerRef = useRef(null);
  fnRef.current = fn;

  if (!schedulerRef.current) {
    schedulerRef.current = rafSchedule((...args) => fnRef.current(...args));
  }

  const cancel = useCallback(() => schedulerRef.current?.cancel(), []);

  useEffect(() => cancel, [cancel]);

  const throttled = useCallback((...args) => {
    schedulerRef.current?.(...args);
  }, []);

  return [throttled, cancel];
}
