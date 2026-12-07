/**
 * Saving a new recipe as a dish (design 6.9): what the dish form does with a
 * pasted link. The page is read again now, after the person has opened it on
 * its site, and the dish gets its name, link, recipe and photo. A dish linking
 * to the recipe is what makes it saved, so there is nothing else to record.
 *
 * Without its recipe: a page that cannot be read now (the card's name and photo
 * are used), and any recipe from a subscription site, which stays on the site.
 */
import { normalizeDishName } from '../../../shared/rules';
import type { LinkPreview, NewRecipeCard } from '../../../shared/types';
import { isApiError, type Api } from '../../api';

export type SaveResult =
  /** A new dish was made; `withRecipe` is false when it has only its link. */
  | { kind: 'saved'; dishId: string; name: string; withRecipe: boolean }
  /** A dish already has that name: nothing was made. */
  | { kind: 'exists'; dishId: string | null; name: string };

export async function saveNewRecipe(api: Api, card: NewRecipeCard): Promise<SaveResult> {
  let preview: LinkPreview | null = null;
  try {
    preview = await api.linkPreview(card.linkUrl);
  } catch {
    // As on the dish form, a failed lookup is silent: save what the card has.
  }
  const name = preview?.title?.trim() || card.name;
  const recipe = card.subscription ? null : (preview?.recipe ?? null);
  try {
    const dish = await api.dishes.create({
      name,
      linkUrl: card.linkUrl,
      recipe,
      photoFromUrl: preview?.imageUrl ?? card.cover?.url ?? null,
    });
    return { kind: 'saved', dishId: dish.id, name: dish.name, withRecipe: recipe != null };
  } catch (e) {
    if (!isApiError(e) || e.code !== 'conflict') throw e;
    // The name is taken (design 7): point to that dish, archived ones included.
    const key = normalizeDishName(name);
    const all = await api.dishes.list({ q: name, archived: 'last' });
    const same = all.find((d) => normalizeDishName(d.name) === key);
    return { kind: 'exists', dishId: same?.id ?? null, name: same?.name ?? name };
  }
}
