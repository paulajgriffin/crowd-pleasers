/**
 * What the Groceries tab remembers on this device (design 6.11): the days
 * chosen, each cook's multiplier, the ticked lines and the items added by hand. Kept in localStorage
 * like the "who are you?" choice; if it is lost, the page starts afresh.
 */
import { addDays } from '../../../shared/dates';
import {
  DEFAULT_SHOPPING_DAYS,
  isShopSection,
  type AddedItem,
  type ShopSection,
} from '../../../shared/groceries';
import type { IsoDate } from '../../../shared/types';
import { GROCERY_CHOICES_KEY as KEY, multipliersFrom } from '../../app/multipliers';

/** Ticks for lines no longer on the list are kept a while, then dropped oldest first. */
const KEEP_TICKS = 300;

export interface GroceryChoices {
  /** The chosen days, in date order. */
  days: IsoDate[];
  /** By cook id; a cook not listed is ×1. The dish page reads and changes them too (app/multipliers.ts). */
  multipliers: Record<string, number>;
  /** `GroceryLine.tickKey`s of ticked lines. */
  ticks: string[];
  /** Items added by hand, in the order added; they stay until removed. */
  added: AddedItem[];
  /** Sections foods were dragged to, by `GroceryLine.key`; they stay until dragged again. */
  sections: Record<string, ShopSection>;
}

/** An id for an item added by hand. Not `crypto.randomUUID`: a phone on the home network is not a secure context. */
export function newItemId(): string {
  return `a-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function defaultDays(today: IsoDate): IsoDate[] {
  return Array.from({ length: DEFAULT_SHOPPING_DAYS }, (_, i) => addDays(today, i));
}

/** The stored choices, with past days dropped; the next 7 days if no day is left. */
export function readChoices(today: IsoDate): GroceryChoices {
  let raw: Partial<GroceryChoices> = {};
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(KEY) ?? '{}');
    if (parsed && typeof parsed === 'object') raw = parsed as Partial<GroceryChoices>;
  } catch {
    // Unreadable: start afresh.
  }
  const days = (Array.isArray(raw.days) ? raw.days : [])
    .filter((d): d is IsoDate => typeof d === 'string' && d >= today)
    .sort();
  // Shared with the dish page (design 6.12), which stores them under this key too.
  const multipliers = multipliersFrom(raw.multipliers);
  const ticks = (Array.isArray(raw.ticks) ? raw.ticks : []).filter(
    (t): t is string => typeof t === 'string',
  );
  const added = (Array.isArray(raw.added) ? raw.added : []).filter(
    (a): a is AddedItem =>
      !!a && typeof a === 'object' && typeof a.id === 'string' && typeof a.text === 'string',
  );
  const sections: Record<string, ShopSection> = {};
  if (raw.sections && typeof raw.sections === 'object') {
    for (const [key, section] of Object.entries(raw.sections)) {
      if (isShopSection(section)) sections[key] = section;
    }
  }
  return { days: days.length ? days : defaultDays(today), multipliers, ticks, added, sections };
}

export function writeChoices(choices: GroceryChoices): void {
  try {
    window.localStorage.setItem(
      KEY,
      JSON.stringify({ ...choices, ticks: choices.ticks.slice(-KEEP_TICKS) }),
    );
  } catch {
    // Private mode or storage full: the choices last until the page is left.
  }
}
