/**
 * Route state the Edit link on the dish page passes to the form, so Save can
 * step back to that page instead of stacking a second copy of it in history.
 */
export const FROM_DISH_PAGE = { fromDishPage: true } as const;

export function cameFromDishPage(state: unknown): boolean {
  return typeof state === 'object' && state != null && 'fromDishPage' in state;
}

const names = new Intl.ListFormat('en', { type: 'conjunction' });

/** "Penny", "Penny and Theo", "Penny, Theo, and Hana" */
export function listNames(people: { name: string }[]): string {
  return names.format(people.map((p) => p.name));
}
