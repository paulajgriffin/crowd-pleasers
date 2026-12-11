/**
 * The Dishes list's filter (design 6.4, Filter): one line that names what is
 * switched on and opens to Course, the six groups of tags, then Diets. How
 * they combine is the shared rule (shared/tags.ts, `passesFilter`).
 */
import { TAG_GROUP_LABELS } from '../../../shared/tags';
import { COURSES, DIETS, type Course, type Diet, type TagList } from '../../../shared/types';
import { Button, Disclosure, ToggleChip } from '../../ui';

export interface FilterChoice {
  tags: string[];
  courses: Course[];
  diets: Diet[];
}

export const NO_FILTER: FilterChoice = { tags: [], courses: [], diets: [] };

/** The filter as the address keeps it: `tag`, `course` and `diet`, each repeated. */
export function readFilter(params: URLSearchParams): FilterChoice {
  return {
    tags: [...new Set(params.getAll('tag'))].filter(Boolean),
    courses: COURSES.filter((c) => params.getAll('course').includes(c)),
    diets: DIETS.filter((d) => params.getAll('diet').includes(d)),
  };
}

export function writeFilter(params: URLSearchParams, filter: FilterChoice): void {
  for (const id of filter.tags) params.append('tag', id);
  for (const course of filter.courses) params.append('course', course);
  for (const diet of filter.diets) params.append('diet', diet);
}

export const filterCount = (f: FilterChoice) => f.tags.length + f.courses.length + f.diets.length;

/** The filter as one piece of text, for a cache key. */
export const filterKey = (f: FilterChoice) =>
  filterCount(f) === 0 ? '' : JSON.stringify([f.tags, f.courses, f.diets]);

const toggled = <T,>(list: readonly T[], item: T, on: boolean): T[] =>
  on ? [...list.filter((x) => x !== item), item] : list.filter((x) => x !== item);

export function DishFilter({
  open,
  onToggle,
  list,
  value,
  onChange,
}: {
  open: boolean;
  onToggle: (next: boolean) => void;
  /** The household's list of tags; undefined until it is read. */
  list: TagList | undefined;
  value: FilterChoice;
  onChange: (next: FilterChoice) => void;
}) {
  // A tag no dish has is left out, unless it is switched on.
  const groups = (list ?? [])
    .map((g) => ({
      ...g,
      tags: g.tags.filter((t) => t.dishCount > 0 || value.tags.includes(t.id)),
    }))
    .filter((g) => g.tags.length > 0);
  const names = [
    ...value.courses,
    ...(list ?? [])
      .flatMap((g) => g.tags)
      .filter((t) => value.tags.includes(t.id))
      .map((t) => t.name),
    ...value.diets,
  ];
  const row = (
    key: string,
    label: string,
    chips: {
      key: string;
      label: string;
      count?: number;
      on: boolean;
      set: (on: boolean) => void;
    }[],
  ) => (
    <div key={key} className="cp-field" role="group" aria-labelledby={`dish-filter-${key}`}>
      <span id={`dish-filter-${key}`} className="cp-field__label">
        {label}
      </span>
      <div className="dish-form__diets">
        {chips.map((chip) => (
          <ToggleChip key={chip.key} pressed={chip.on} onChange={chip.set}>
            {chip.label}
            {chip.count !== undefined && <span className="cp-muted"> {chip.count}</span>}
          </ToggleChip>
        ))}
      </div>
    </div>
  );

  return (
    <Disclosure
      open={open}
      onToggle={onToggle}
      summary={
        <>
          Filter
          <span className="cp-muted dish-form__details-summary">
            {names.length > 0 ? names.join(' · ') : 'By course, tag or diet'}
          </span>
        </>
      }
    >
      <div className="dish-form__details">
        {row(
          'course',
          'Course',
          COURSES.map((course) => ({
            key: course,
            label: course,
            on: value.courses.includes(course),
            set: (on) => onChange({ ...value, courses: toggled(value.courses, course, on) }),
          })),
        )}
        {groups.map((g) =>
          row(
            g.group,
            TAG_GROUP_LABELS[g.group],
            g.tags.map((tag) => ({
              key: tag.id,
              label: tag.name,
              count: tag.dishCount,
              on: value.tags.includes(tag.id),
              set: (on) => onChange({ ...value, tags: toggled(value.tags, tag.id, on) }),
            })),
          ),
        )}
        {row(
          'diets',
          'Diets',
          DIETS.map((diet) => ({
            key: diet,
            label: diet,
            on: value.diets.includes(diet),
            set: (on) => onChange({ ...value, diets: toggled(value.diets, diet, on) }),
          })),
        )}
        {filterCount(value) > 0 && (
          <div>
            <Button size="sm" variant="quiet" onClick={() => onChange(NO_FILTER)}>
              Clear filter
            </Button>
          </div>
        )}
      </div>
    </Disclosure>
  );
}
