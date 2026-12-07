import { describe, expect, it } from 'vitest';
import { sharedLink } from '../../src/web/features/dishes/shared-link';

describe('sharedLink (design 6.6, From the share sheet)', () => {
  it('keeps a plain link as shared', () => {
    const url = 'https://smittenkitchen.com/2010/04/new-york-cheesecake/';
    expect(sharedLink(url)).toBe(url);
    expect(sharedLink('https://cooking.nytimes.com/recipes/123?smid=share')).toBe(
      'https://cooking.nytimes.com/recipes/123?smid=share',
    );
  });

  it('takes the first web address out of shared text', () => {
    expect(
      sharedLink('Look at this: https://www.recipetineats.com/chicken-chasseur/ and http://x.com'),
    ).toBe('https://www.recipetineats.com/chicken-chasseur/');
    expect(sharedLink('Black bean soup\nhttps://smittenkitchen.com/a/ ')).toBe(
      'https://smittenkitchen.com/a/',
    );
  });

  it('gives nothing without a web address', () => {
    for (const t of [null, '', 'Black bean soup', 'ftp://example.com/x', 'https://localhost/x']) {
      expect(sharedLink(t), String(t)).toBe('');
    }
  });
});
