/**
 * How much of each planned dish to make (design 6.11 and 6.12): one multiplier
 * for each cook, kept on this device and shared by the Groceries list and the
 * dish page opened from that cook. It lives in the Groceries tab's stored
 * choices, under their key and in their shape, so nothing stored earlier is lost.
 */
import { MULTIPLIERS } from '../../shared/groceries';

/** Where the Groceries tab keeps its choices; `multipliers` is one of them. */
export const GROCERY_CHOICES_KEY = 'crowd-pleasers.groceries';

function readStored(): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(GROCERY_CHOICES_KEY) ?? '{}');
    if (parsed && typeof parsed === 'object') return parsed as Record<string, unknown>;
  } catch {
    // Unreadable: start afresh.
  }
  return {};
}

/** A stored value's multipliers, by cook id: only the steps the stepper has (0 is Skip). */
export function multipliersFrom(raw: unknown): Record<string, number> {
  const multipliers: Record<string, number> = {};
  if (raw && typeof raw === 'object') {
    for (const [cookId, m] of Object.entries(raw)) {
      if ((MULTIPLIERS as readonly unknown[]).includes(m)) multipliers[cookId] = m as number;
    }
  }
  return multipliers;
}

/** Every stored multiplier, by cook id; a cook not listed is ×1. */
export function readMultipliers(): Record<string, number> {
  return multipliersFrom(readStored().multipliers);
}

/** Store one cook's multiplier, leaving the rest of the Groceries choices as they are. */
export function writeMultiplier(cookId: string, multiplier: number): void {
  try {
    const stored = readStored();
    window.localStorage.setItem(
      GROCERY_CHOICES_KEY,
      JSON.stringify({
        ...stored,
        multipliers: { ...multipliersFrom(stored.multipliers), [cookId]: multiplier },
      }),
    );
  } catch {
    // Private mode or storage full: the multiple lasts until the page is left.
  }
}
