/** Which dish has a page's link (design 6.6, From the browser bookmark). */
import { describe, expect, it } from 'vitest';
import { recipeFromText } from '../../src/shared/recipe';
import { dishWithLink, pageKey } from '../../src/shared/rules';

const PAGE = 'https://cooking.example.com/recipes/17-gratin';

describe('pageKey', () => {
  it('is the same for one page however it was shared', () => {
    for (const link of [
      `${PAGE}/`,
      ` ${PAGE}?smid=ck-recipe-iOS-share `,
      `${PAGE}?utm_source=x&unlocked_article_code=1.2.3#steps`,
      PAGE.replace('https://', 'http://www.'),
    ]) {
      expect(pageKey(link), link).toBe(pageKey(PAGE));
    }
    expect(pageKey('https://a.com/r?id=1&x=2')).toBe(pageKey('https://a.com/r?x=2&id=1'));
  });

  it('differs for other pages, and is null for what is not a web address', () => {
    expect(pageKey('https://a.com/r?id=1')).not.toBe(pageKey('https://a.com/r?id=2'));
    expect(pageKey(`${PAGE}-2`)).not.toBe(pageKey(PAGE));
    for (const link of [null, '', 'gratin', 'javascript:alert(1)']) {
      expect(pageKey(link)).toBeNull();
    }
  });
});

describe('dishWithLink', () => {
  const recipe = recipeFromText('Ingredients\n- 3 cups cream');
  const dish = (id: string, over = {}) => ({
    id,
    linkUrl: PAGE as string | null,
    recipe: null as typeof recipe,
    archivedAt: null as never,
    ...over,
  });

  it('prefers a dish without a recipe, then one that is not archived', () => {
    const full = dish('full', { recipe });
    const archived = dish('archived', { archivedAt: '2026-12-01T00:00:00.000Z' });
    expect(dishWithLink([full, archived, dish('bare')], PAGE)?.id).toBe('bare');
    expect(dishWithLink([full, archived], PAGE)?.id).toBe('archived');
    expect(dishWithLink([full], PAGE)?.id).toBe('full');
  });

  it('never matches dishes without a link', () => {
    expect(dishWithLink([dish('none', { linkUrl: null })], PAGE)).toBeNull();
    expect(dishWithLink([dish('none', { linkUrl: null })], '')).toBeNull();
  });
});
