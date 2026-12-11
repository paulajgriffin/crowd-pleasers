/**
 * The dish form's Tags line (design 6.6, Tags): one line that shows the dish's
 * tags in brief and opens to the six groups, each a row of switches for the
 * household's tags in that group.
 */
import { TAG_GROUP_LABELS } from '../../../shared/tags';
import type { TagList } from '../../../shared/types';
import { Disclosure, ToggleChip } from '../../ui';

export function DishTagFields({
  open,
  onToggle,
  list,
  selected,
  onChange,
}: {
  open: boolean;
  onToggle: (next: boolean) => void;
  /** The household's list (GET /api/tags). */
  list: TagList;
  /** The ids switched on, as they stand. */
  selected: ReadonlySet<string>;
  onChange: (tagId: string, on: boolean) => void;
}) {
  const groups = list.filter((g) => g.tags.length > 0);
  if (groups.length === 0) return null;
  const summary = groups
    .flatMap((g) => g.tags)
    .filter((t) => selected.has(t.id))
    .map((t) => t.name)
    .join(' · ');
  return (
    <Disclosure
      open={open}
      onToggle={onToggle}
      summary={
        <>
          Tags
          <span className="cp-muted dish-form__details-summary">
            {summary || 'Main ingredient, kind of dish and more'}
          </span>
        </>
      }
    >
      <div className="dish-form__details">
        {groups.map(({ group, tags }) => (
          <div
            key={group}
            className="cp-field"
            role="group"
            aria-labelledby={`dish-form-tags-${group}`}
          >
            <span id={`dish-form-tags-${group}`} className="cp-field__label">
              {TAG_GROUP_LABELS[group]}
            </span>
            <div className="dish-form__diets">
              {tags.map((tag) => (
                <ToggleChip
                  key={tag.id}
                  pressed={selected.has(tag.id)}
                  onChange={(on) => onChange(tag.id, on)}
                >
                  {tag.name}
                </ToggleChip>
              ))}
            </div>
          </div>
        ))}
      </div>
    </Disclosure>
  );
}
