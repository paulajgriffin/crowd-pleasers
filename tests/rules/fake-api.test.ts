import { beforeEach, describe, expect, it } from 'vitest';
import { addDays } from '../../src/shared/dates';
import { SuggestionsView } from '../../src/shared/types';
import { createFakeApi } from '../../src/web/api/fake';
import { createFakeStore, setFakeDelay } from '../../src/web/api/fake/store';
import type { Api } from '../../src/web/api/types';

setFakeDelay(0);

let api: Api;
let today: string;

beforeEach(async () => {
  api = createFakeApi(createFakeStore('America/Los_Angeles'));
  today = (await api.bootstrap()).today;
});

describe('fake Api enforces design section 7', () => {
  it('dish names are unique ignoring case and spaces', async () => {
    await expect(api.dishes.create({ name: '  ravioli ' })).rejects.toMatchObject({
      code: 'conflict',
    });
    const d = await api.dishes.create({ name: 'Pho', linkUrl: '' });
    expect(d.linkUrl).toBeNull();
    await expect(api.dishes.create({ name: '' })).rejects.toMatchObject({ code: 'invalid' });
  });

  it('a dish link has to be a web address, on create and on edit', async () => {
    const refused = { code: 'invalid', message: 'A link has to start with http:// or https://.' };
    await expect(
      api.dishes.create({ name: 'Pho', linkUrl: 'javascript:alert(1)' }),
    ).rejects.toMatchObject(refused);
    expect((await api.dishes.list()).some((d) => d.name === 'Pho')).toBe(false);
    await expect(
      api.dishes.update('d-soup', { linkUrl: 'example.com/soup' }),
    ).rejects.toMatchObject(refused);
    const before = (await api.dishes.get('d-soup')).linkUrl;
    expect(before).toMatch(/^https:/);
    // Other edits, an emptied link and a web address are all fine.
    await api.dishes.update('d-soup', { notes: 'More cumin' });
    expect(
      (await api.dishes.update('d-soup', { linkUrl: 'http://example.com/soup' })).linkUrl,
    ).toBe('http://example.com/soup');
    expect((await api.dishes.update('d-soup', { linkUrl: '' })).linkUrl).toBeNull();
  });

  it('a dish cannot be on one day twice, and moves respect the rules', async () => {
    await expect(api.cooks.create({ dishId: 'd-soup', date: today })).rejects.toMatchObject({
      code: 'conflict',
    });
    // c-15 (soup tonight) has a rating, so it cannot move into the future.
    await expect(api.cooks.move('c-15', { date: addDays(today, 2) })).rejects.toMatchObject({
      code: 'rule',
    });
    // c-16 (galette tonight) has none, so it can.
    const moved = await api.cooks.move('c-16', { date: addDays(today, 2) });
    expect(moved.date).toBe(addDays(today, 2));
    // Burgers are on tomorrow; another burgers cook cannot move there.
    await expect(api.cooks.move('c-09', { date: addDays(today, 1) })).rejects.toMatchObject({
      code: 'conflict',
    });
  });

  it('keeps each day in its order: added last, reordered or moved to an index', async () => {
    const idsOn = async (date: string) =>
      (await api.plan.get(date, date)).days[0]!.cooks.map((c) => c.id);
    const tonight = await idsOn(today);
    expect(tonight.length).toBeGreaterThan(1);
    const last = tonight.at(-1)!;
    // Reorder tonight, even though some of it has feedback.
    await api.cooks.move(last, { date: today, index: 0 });
    expect(await idsOn(today)).toEqual([last, ...tonight.slice(0, -1)]);
    // A new dish goes last.
    const d = await api.dishes.create({ name: 'Pho' });
    const added = await api.cooks.create({ dishId: d.id, date: today });
    expect((await idsOn(today)).at(-1)).toBe(added.id);
    // Moved to another day at an index, it lands there.
    const later = addDays(today, 6);
    const before = await idsOn(later);
    await api.cooks.move(added.id, { date: later, index: 0 });
    expect(await idsOn(later)).toEqual([added.id, ...before]);
  });

  it('feedback saves field by field, empty rows are deleted, future cooks refuse it', async () => {
    const stored = await api.feedback.set('c-16', 'p-penny', { stars: 4 });
    expect(stored).toEqual({ personId: 'p-penny', stars: 4, comment: '', madeIt: false });
    await api.feedback.set('c-16', 'p-penny', { comment: 'Lovely' });
    let sheet = await api.days.get(today);
    expect(sheet.cooks[1]!.feedback).toEqual([
      { personId: 'p-penny', stars: 4, comment: 'Lovely', madeIt: false },
    ]);
    await api.feedback.set('c-16', 'p-penny', { stars: null });
    expect(await api.feedback.set('c-16', 'p-penny', { comment: ' ' })).toBeNull();
    sheet = await api.days.get(today);
    expect(sheet.cooks[1]!.feedback).toEqual([]);

    await expect(api.feedback.set('c-18', 'p-penny', { stars: 5 })).rejects.toMatchObject({
      code: 'rule',
    });
  });

  it('removing a cook takes its feedback; cooked dishes and people with feedback are protected', async () => {
    await expect(api.dishes.remove('d-risotto')).rejects.toMatchObject({ code: 'rule' });
    await expect(api.people.remove('p-theo')).rejects.toMatchObject({ code: 'rule' });

    await api.cooks.remove('c-15');
    const soup = await api.dishes.get('d-soup');
    expect(soup.history.some((h) => h.id === 'c-15')).toBe(false);

    // Shakshuka was on a past day, never rated: cooked, until it is taken off that day.
    await expect(api.dishes.remove('d-shakshuka')).rejects.toMatchObject({ code: 'rule' });
    await api.cooks.remove('c-07');
    await api.dishes.remove('d-shakshuka');
    await expect(api.dishes.get('d-shakshuka')).rejects.toMatchObject({ code: 'not_found' });

    const newbie = await api.people.create({ name: 'Guestless' });
    await api.people.remove(newbie.id);
    expect((await api.people.list()).map((p) => p.name)).toEqual(['Penny', 'Theo', 'Hana']);
  });

  it('link previews: known links propose a photo and recipe, unknown ones fail silently', async () => {
    const known = await api.linkPreview('https://smittenkitchen.com/2010/04/new-york-cheesecake/');
    expect(known.title).toBe('New York cheesecake');
    expect(known.imageUrl).toMatch(/^https:/);
    expect(known.recipe?.recipeYield).toBe('Makes 1 10-inch cheesecake');
    expect(await api.linkPreview('https://example.com/nothing')).toEqual({
      title: null,
      imageUrl: null,
      recipe: null,
    });
    const d = await api.dishes.create({ name: 'Cheesecake 2', photoFromUrl: known.imageUrl });
    expect(d.photo?.url).toBe(known.imageUrl);
  });
});

describe('fake Api suggested dishes (design section 5, Suggestions)', () => {
  it('gives the suggested dishes in the contract’s shape', async () => {
    const view = await api.suggestions.get();
    expect(SuggestionsView.parse(view)).toEqual(view);
    expect(view.today).toBe(today);
    expect(view.dishes.map((d) => d.name)).toEqual([
      'Mac and cheese',
      'Shrimp tacos',
      'Lamb kofta',
      'Lemon pasta',
      'Miso salmon',
      'Pot roast',
      'Red lentil dal',
    ]);
  });

  it('putting a dish on a day takes it out, and what the others share follows the plan', async () => {
    const before = await api.suggestions.get();
    const mac = before.dishes.find((d) => d.id === 'd-mac')!;
    expect(mac.reason).toMatchObject({ part: 'shares', foods: ['cheddar', 'butter'] });

    const cook = await api.cooks.create({ dishId: 'd-salmon', date: addDays(today, 5) });
    const after = await api.suggestions.get();
    expect(after.dishes.map((d) => d.name)).not.toContain('Miso salmon');
    expect(after.dishes).toHaveLength(before.dishes.length - 1);

    // Taking the burgers off tomorrow leaves the mac and cheese only the risotto's butter.
    await api.cooks.remove('c-18');
    const noBurgers = await api.suggestions.get();
    expect(noBurgers.dishes.find((d) => d.id === 'd-mac')!.reason).toEqual({
      part: 'shares',
      foods: ['butter'],
      date: addDays(today, 4),
    });

    // Off its day again, the salmon is suggested again; archived, it is not.
    await api.cooks.remove(cook.id);
    expect((await api.suggestions.get()).dishes.map((d) => d.name)).toContain('Miso salmon');
    await api.dishes.archive('d-salmon');
    expect((await api.suggestions.get()).dishes.map((d) => d.name)).not.toContain('Miso salmon');
  });
});

describe('fake Api day notes', () => {
  it('sets, replaces, empties and removes a note like the server', async () => {
    const day = addDays(today, 5);
    expect(await api.days.setNote(day, { text: ' Eating out ' })).toEqual({
      date: day,
      text: 'Eating out',
    });
    await api.days.setNote(day, { text: 'Out: pizza' });
    expect((await api.plan.get(day, day)).days[0]!.note).toBe('Out: pizza');
    expect(await api.days.setNote(day, { text: '' })).toBeNull();
    expect((await api.plan.get(day, day)).days[0]!.note).toBeNull();
    await api.days.setNote(day, { text: 'Leftovers' });
    await api.days.removeNote(day);
    expect((await api.plan.get(day, day)).days[0]!.note).toBeNull();
    await expect(api.days.setNote(day, { text: 'x'.repeat(81) })).rejects.toMatchObject({
      code: 'invalid',
    });
  });

  it('moves a note like the server, refused onto a day that has one', async () => {
    const from = addDays(today, 2);
    await expect(api.days.moveNote(from, { date: addDays(today, -2) })).rejects.toMatchObject({
      code: 'conflict',
      message: 'That day already has a note.',
    });
    expect(await api.days.moveNote(from, { date: addDays(today, 5) })).toEqual({
      date: addDays(today, 5),
      text: 'Out: Thai place',
    });
    await expect(api.days.moveNote(from, { date: today })).rejects.toMatchObject({
      code: 'not_found',
    });
  });

  it('the fixtures have a past day with only a note and one coming up', async () => {
    const plan = await api.plan.get(addDays(today, -2), addDays(today, 2));
    expect(plan.days[0]).toMatchObject({ cooks: [], note: 'Leftovers' });
    expect(plan.days[4]!.note).toBe('Out: Thai place');
  });
});
