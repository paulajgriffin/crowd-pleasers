import { noteKind } from '../../../shared/rules';
import type { NoteKind } from '../../../shared/types';
import type { IconName } from '../../ui';

const ICONS: Record<NoteKind, IconName> = {
  leftovers: 'leftovers',
  out: 'utensils',
  other: 'note',
};

/**
 * The icon for a day note (design 6.1), from its words: leftovers get a food
 * container, dining out a knife and fork, any other note a written page.
 */
export function noteIcon(text: string): IconName {
  return ICONS[noteKind(text)];
}
