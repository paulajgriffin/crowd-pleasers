import type { IconName } from '../../ui';

/**
 * The icon for a day note (design 6.1), from its words: leftovers get a food
 * container, dining out a knife and fork, any other note a written page.
 */
export function noteIcon(text: string): IconName {
  const t = text.trim().toLowerCase();
  if (/\bleft-?overs?\b/.test(t)) return 'leftovers';
  if (
    /^out\b/.test(t) ||
    /\b(eat(ing)? out|din(e|ing) out|out to (eat|dinner|lunch)|dinner out|lunch out|night out|take-?out|take-?away|take out|restaurant)\b/.test(
      t,
    )
  ) {
    return 'utensils';
  }
  return 'note';
}
