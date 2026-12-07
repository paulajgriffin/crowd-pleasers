import { useEffect, useRef, useState } from 'react';

/**
 * Whether this browser can keep the screen on at all: it offers the Screen
 * Wake Lock only over a secure connection (the deployed app, not a phone on
 * the home network in development). Where it cannot, the dish page does not
 * offer to (design 6.5, Keep screen on).
 */
export function canKeepScreenOn(): boolean {
  return typeof navigator !== 'undefined' && 'wakeLock' in navigator;
}

/**
 * Keeps the screen on while `wanted` and the calling screen is in front
 * (design 6.12), with the browser's Screen Wake Lock. It asks when it is first
 * wanted and again each time the page becomes visible, since the browser drops
 * the lock whenever the page is hidden, and lets it go when no longer wanted
 * or on leaving.
 *
 * Returns whether the screen is being kept on right now. The browser may
 * refuse (on a low battery, for instance): `onRefused` is then called, so the
 * switch that asked can go back to off and never claim what is not so.
 */
export function useWakeLock(wanted: boolean, onRefused?: () => void): boolean {
  const [held, setHeld] = useState(false);
  const refused = useRef(onRefused);
  useEffect(() => {
    refused.current = onRefused;
  });
  useEffect(() => {
    if (!wanted || !canKeepScreenOn()) return;
    let sentinel: WakeLockSentinel | null = null;
    let asking = false;
    let left = false;
    const onRelease = () => {
      sentinel = null;
      if (!left) setHeld(false);
    };
    const ask = async () => {
      if (left || asking || sentinel || document.visibilityState !== 'visible') return;
      asking = true;
      try {
        const lock = await navigator.wakeLock.request('screen');
        if (left) {
          void lock.release();
          return;
        }
        sentinel = lock;
        lock.addEventListener('release', onRelease);
        setHeld(true);
      } catch {
        // Refused: the screen sleeps as usual, and whoever asked is told.
        if (!left) {
          setHeld(false);
          refused.current?.();
        }
      } finally {
        asking = false;
      }
    };
    const onVisibility = () => void ask();
    void ask();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      left = true;
      document.removeEventListener('visibilitychange', onVisibility);
      void sentinel?.release();
      setHeld(false);
    };
  }, [wanted]);
  return held;
}
