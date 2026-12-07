/**
 * Settings stored on this device (design 6.7, **On this device**), like the
 * "who are you?" choice: each phone or computer chooses for itself, and the
 * server never knows. Changes apply at once everywhere on the page, and in
 * other tabs through the `storage` event.
 */
import { useCallback, useSyncExternalStore } from 'react';
import { dayMarks, type DayMark } from '../../shared/holidays';
import type { IsoDate } from '../../shared/types';

const HOLIDAYS_KEY = 'crowd-pleasers.show-holidays';
const FOOD_DAYS_KEY = 'crowd-pleasers.show-food-days';

const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener('storage', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', listener);
  };
}

/** Choices that could not be stored (private mode, blocked storage), by key. */
const fallback = new Map<string, boolean>();

function readOnByDefault(key: string): boolean {
  const kept = fallback.get(key);
  if (kept !== undefined) return kept;
  try {
    // On unless this device turned it off.
    return window.localStorage.getItem(key) !== 'off';
  } catch {
    return true;
  }
}

/** An on-by-default switch stored on this device, and a setter. */
function useDeviceSwitch(key: string): [boolean, (on: boolean) => void] {
  const snapshot = useCallback(() => readOnByDefault(key), [key]);
  const on = useSyncExternalStore(subscribe, snapshot, () => true);
  const set = useCallback(
    (next: boolean) => {
      try {
        window.localStorage.setItem(key, next ? 'on' : 'off');
        fallback.delete(key);
      } catch {
        // The choice lasts for this page only.
        fallback.set(key, next);
      }
      listeners.forEach((l) => l());
    },
    [key],
  );
  return [on, set];
}

/** Whether this device shows holidays on the Plan and in Schedule, and a setter. */
export function useShowHolidays(): [boolean, (show: boolean) => void] {
  return useDeviceSwitch(HOLIDAYS_KEY);
}

/** Whether this device shows food days on the Plan and in Schedule, and a setter. */
export function useShowFoodDays(): [boolean, (show: boolean) => void] {
  return useDeviceSwitch(FOOD_DAYS_KEY);
}

const KEEP_SCREEN_ON_KEY = 'crowd-pleasers.keep-screen-on';
/** The day the switch was pressed on, when it could not be stored. */
let keepScreenOnFallback: string | null | undefined;

function readKeepScreenOn(): string | null {
  if (keepScreenOnFallback !== undefined) return keepScreenOnFallback;
  try {
    return window.localStorage.getItem(KEEP_SCREEN_ON_KEY);
  } catch {
    return null;
  }
}

/**
 * Keep screen on (design 6.5 and 6.12): one choice for every dish page on this
 * device, off to start with and kept until the day changes. It is stored as
 * the day it was pressed on, so the next day starts with it off; a dinner's
 * other tabs follow through the `storage` event.
 */
export function useKeepScreenOn(today: IsoDate): [boolean, (on: boolean) => void] {
  const day = useSyncExternalStore(subscribe, readKeepScreenOn, () => null);
  const set = useCallback(
    (on: boolean) => {
      try {
        if (on) window.localStorage.setItem(KEEP_SCREEN_ON_KEY, today);
        else window.localStorage.removeItem(KEEP_SCREEN_ON_KEY);
        keepScreenOnFallback = undefined;
      } catch {
        // The choice lasts for this page only.
        keepScreenOnFallback = on ? today : null;
      }
      listeners.forEach((l) => l());
    },
    [today],
  );
  return [day === today, set];
}

/** What a day is named for on this device: its holiday, then food days, each if shown. */
export function useDayMarks(): (date: IsoDate) => DayMark[] {
  const [holidays] = useShowHolidays();
  const [foodDays] = useShowFoodDays();
  return useCallback(
    (date: IsoDate) => dayMarks(date, { holidays, foodDays }),
    [holidays, foodDays],
  );
}
