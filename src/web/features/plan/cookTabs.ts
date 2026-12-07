/**
 * Cook, on a laptop (design 6.12): each of today's dishes with a stored recipe
 * opens in its own browser tab, and the browser's row of tabs is the way
 * between them. There is no selector in the app.
 */
import type { CookCard } from '../../../shared/types';
import { paths } from '../../app/paths';

export interface CookTabsResult {
  /** Tabs that are open now: newly opened, or still open from an earlier press. */
  opened: number;
  /** Dishes with a recipe: the tabs asked for. */
  wanted: number;
}

/**
 * Open the dishes' pages, each at its cook, one tab for each. Call it straight
 * from the press of the button: a browser opens tabs only then, and until
 * pop-ups are allowed for the site it opens the first and blocks the rest,
 * which the result says.
 */
export function openCookTabs(cooks: CookCard[]): CookTabsResult {
  let opened = 0;
  let first: Window | null = null;
  for (const cook of cooks) {
    // Each dish has one tab, under its cook's name. A tab still open under that
    // name comes back as it is; a new one starts blank and is sent to the dish.
    const tab = window.open('', `crowd-pleasers-cook-${cook.id}`);
    if (!tab) continue; // Blocked.
    opened += 1;
    first ??= tab;
    let blank: boolean;
    try {
      blank = tab.location.href === 'about:blank';
    } catch {
      // The tab has since gone to another site: it is left as it is.
      blank = false;
    }
    if (blank) {
      tab.location.href = new URL(
        paths.dishCook(cook.dish.id, cook.id),
        window.location.origin,
      ).href;
    }
  }
  // Which tab ends in front is the browser's to decide; the first dish is asked for.
  first?.focus();
  return { opened, wanted: cooks.length };
}
