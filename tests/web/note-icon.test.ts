import { describe, expect, it } from 'vitest';
import { noteIcon } from '../../src/web/features/plan/noteIcon';

describe('noteIcon (design 6.1)', () => {
  it('shows a container for leftovers', () => {
    for (const t of [
      'Leftovers',
      'Leftovers: Lasagna',
      'leftover risotto',
      'Left-overs',
      'Leftover chili from Sunday',
    ]) {
      expect(noteIcon(t), t).toBe('leftovers');
    }
  });
  it('shows a knife and fork for dining out', () => {
    for (const t of [
      'Dining out',
      'Dining out: Thai place',
      'Eating out',
      'Out: Thai place',
      'out for pizza',
      'Dinner out with the Lees',
      'Takeout',
      'take-away curry',
      'Out to eat',
      'Restaurant week',
    ]) {
      expect(noteIcon(t), t).toBe('utensils');
    }
  });
  it('shows a page for any other note', () => {
    for (const t of [
      'Grandma visiting',
      "Theo's birthday",
      'Outdoor grill night',
      'Without Penny',
    ]) {
      expect(noteIcon(t), t).toBe('note');
    }
  });
});
