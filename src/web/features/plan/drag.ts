/**
 * Drag a dish to a new place in its day or another day, a day note to another
 * day, or a dish from the recipe box onto a day (design 6.1, desktop only).
 */
import { checkAddCook, checkMoveCook, checkMoveNote, type RuleCheck } from '../../../shared/rules';
import type { CookCard, DishRef, IsoDate, PlanDay, SuggestionPart } from '../../../shared/types';

/** What is being dragged: a dish on a day, a day's note, or a dish from the recipe box. */
export type Dragged =
  | { kind: 'cook'; cook: CookCard }
  | { kind: 'note'; date: IsoDate; text: string }
  | {
      kind: 'dish';
      dish: DishRef;
      /**
       * It was a suggested dish: the part that gave its reason, for the usage
       * log (design section 5, Suggestions).
       */
      suggested?: SuggestionPart;
      /** Told the day it was dropped on: the recipe box holds a suggested row in its place. */
      onDropped?: (date: IsoDate) => void;
    };

export interface PlanDrag {
  /** The card or note being dragged, if any. */
  dragging: Dragged | null;
  start: (item: Dragged) => void;
  end: () => void;
  /** Drop on a day; for a card, `index` is its place among that day's other cards. */
  drop: (date: string, index?: number) => void;
}

/** The day the dragged item is on now; none for a dish from the recipe box. */
export const draggedFrom = (item: Dragged): IsoDate | null =>
  item.kind === 'cook' ? item.cook.date : item.kind === 'note' ? item.date : null;

/**
 * Whether the dragged item may land on a day: the same rules as "Move to
 * another day" and as adding a dish (section 7). Its own day is not a move (a
 * dish may reorder there).
 */
export function dropCheck(item: Dragged, day: PlanDay, today: string): RuleCheck | null {
  if (item.kind === 'dish') {
    return checkAddCook({ dishAlreadyOnDay: day.cooks.some((c) => c.dish.id === item.dish.id) });
  }
  if (day.date === draggedFrom(item)) return null;
  if (item.kind === 'note') return checkMoveNote({ targetHasNote: day.note != null });
  return checkMoveCook({
    targetDate: day.date,
    today,
    hasActivity: item.cook.stats.hasActivity,
    dishAlreadyOnTarget: day.cooks.some((c) => c.dish.id === item.cook.dish.id),
  });
}

/**
 * Where a dragged card would land in a day: its index among the day's other
 * cards (`cards`, top to bottom, without the dragged one), from the pointer's
 * height against each card's middle. The phone's cards and the desktop meal
 * card's rows are both one under another, so height is all it needs.
 */
export function dropIndex(cards: Element[], pointerY: number): number {
  return cards.filter((el) => {
    const r = el.getBoundingClientRect();
    return r.top + r.height / 2 < pointerY;
  }).length;
}

/** The cards in day order with the dragged one placed at `index`. */
export function withCardAt(cooks: CookCard[], cook: CookCard, index?: number): CookCard[] {
  const others = cooks.filter((c) => c.id !== cook.id);
  const at = index === undefined ? others.length : Math.min(index, others.length);
  return [...others.slice(0, at), cook, ...others.slice(at)];
}
