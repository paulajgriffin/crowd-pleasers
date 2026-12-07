/**
 * Where a dish page was left (design 6.12, "A dish reopens where it was
 * left"): how far down it was scrolled, for a page opened from a cook, kept on
 * this device until the day changes. So going to another of the dinner's
 * dishes and back, on a phone or in one tab, does not lose the step.
 */
import type { IsoDate } from '../../../shared/types';

const KEY = 'crowd-pleasers.dish-place';

interface Stored {
  /** The household's day the places were kept on. */
  day: IsoDate;
  /** Scroll position by cook id. */
  places: Record<string, number>;
}

function read(today: IsoDate): Record<string, number> {
  try {
    const stored = JSON.parse(window.localStorage.getItem(KEY) ?? 'null') as Stored | null;
    if (stored && stored.day === today && stored.places && typeof stored.places === 'object') {
      return Object.fromEntries(
        Object.entries(stored.places).filter(([, top]) => typeof top === 'number'),
      );
    }
  } catch {
    // Unreadable or blocked: every dish opens at its top.
  }
  return {};
}

/** How far down the page of this cook was left today; 0 when it was not, or on another day. */
export function readPlace(today: IsoDate, cookId: string): number {
  return read(today)[cookId] ?? 0;
}

export function writePlace(today: IsoDate, cookId: string, top: number): void {
  try {
    const stored: Stored = { day: today, places: { ...read(today), [cookId]: Math.round(top) } };
    window.localStorage.setItem(KEY, JSON.stringify(stored));
  } catch {
    // The place lasts until the page is left.
  }
}
