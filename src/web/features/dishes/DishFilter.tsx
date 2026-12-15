/**
 * The Dishes list's filter (design 6.4, Filter). To the household every word on
 * a dish is a tag: its tags, and its course, cuisines, methods and diets. Any
 * number can be on at once, chosen three ways: offered while the search field
 * is typed in (`FilterOffered`), from the whole list (`DishFilter`), or from a
 * link on a dish's page (`filterPath`). What is on shows as a row of its own
 * (`FilterChosen`). How they combine is the shared rule (shared/tags.ts,
 * `passesFilter`).
 */
import { CUISINES, METHODS } from '../../../shared/details';
import { meantBy, TAG_GROUP_LABELS } from '../../../shared/tags';
import {
  COURSES,
  DIETS,
  DISH_FILTER_WORD_MAX,
  type Course,
  type Diet,
  type TagList,
} from '../../../shared/types';
import { paths } from '../../app/paths';
import { Button, Disclosure, ToggleChip } from '../../ui';

export interface FilterChoice {
  tags: string[];
  courses: Course[];
  cuisines: string[];
  methods: string[];
  diets: Diet[];
}

export const NO_FILTER: FilterChoice = {
  tags: [],
  courses: [],
  cuisines: [],
  methods: [],
  diets: [],
};

/** A cuisine or method from the address: trimmed, once, in the app's spelling when it has one. */
function words(values: string[], known: readonly string[]): string[] {
  const out: string[] = [];
  for (const value of values) {
    const typed = value.trim().slice(0, DISH_FILTER_WORD_MAX);
    if (typed === '') continue;
    const word = known.find((k) => k.toLowerCase() === typed.toLowerCase()) ?? typed;
    if (!out.some((o) => o.toLowerCase() === word.toLowerCase())) out.push(word);
  }
  return out;
}

/** The filter as the address keeps it: `tag`, `course`, `cuisine`, `method` and `diet`, each repeated. */
export function readFilter(params: URLSearchParams): FilterChoice {
  return {
    tags: [...new Set(params.getAll('tag'))].filter(Boolean),
    courses: COURSES.filter((c) => params.getAll('course').includes(c)),
    cuisines: words(params.getAll('cuisine'), CUISINES),
    methods: words(params.getAll('method'), METHODS),
    diets: DIETS.filter((d) => params.getAll('diet').includes(d)),
  };
}

export function writeFilter(params: URLSearchParams, filter: FilterChoice): void {
  for (const id of filter.tags) params.append('tag', id);
  for (const course of filter.courses) params.append('course', course);
  for (const cuisine of filter.cuisines) params.append('cuisine', cuisine);
  for (const method of filter.methods) params.append('method', method);
  for (const diet of filter.diets) params.append('diet', diet);
}

/** The Dishes list showing only the dishes with this: where a tag or a detail on a dish links to. */
export function filterPath(only: Partial<FilterChoice>): string {
  const params = new URLSearchParams();
  writeFilter(params, { ...NO_FILTER, ...only });
  return `${paths.dishes()}?${params.toString()}`;
}

export const filterCount = (f: FilterChoice) =>
  f.tags.length + f.courses.length + f.cuisines.length + f.methods.length + f.diets.length;

/** The filter as one piece of text, for a cache key. */
export const filterKey = (f: FilterChoice) =>
  filterCount(f) === 0 ? '' : JSON.stringify([f.tags, f.courses, f.cuisines, f.methods, f.diets]);

const toggled = <T,>(list: readonly T[], item: T, on: boolean): T[] =>
  on ? [...list.filter((x) => x !== item), item] : list.filter((x) => x !== item);

/** One thing to switch on or off, whatever kind of word it is. */
export interface FilterOption {
  key: string;
  label: string;
  /** How many dishes have it: known for tags only. */
  count?: number;
  on: boolean;
  /** The choice with this one switched on or off. */
  set: (on: boolean) => FilterChoice;
}

interface FilterRow {
  key: string;
  label: string;
  options: FilterOption[];
}

/**
 * Everything there is to pick, in the order it is shown and offered: Course,
 * Cuisine, Method, the six groups of tags, Diets. A tag no dish has is left
 * out unless it is on; Cuisine and Method list the app's own, and any other
 * that is on (one reached from a dish's page).
 */
export function filterRows(list: TagList | undefined, value: FilterChoice): FilterRow[] {
  const also = (known: readonly string[], chosen: string[]) => [
    ...known,
    ...chosen.filter((c) => !known.includes(c)),
  ];
  return [
    {
      key: 'course',
      label: 'Course',
      options: COURSES.map((course) => ({
        key: `course:${course}`,
        label: course,
        on: value.courses.includes(course),
        set: (on: boolean) => ({ ...value, courses: toggled(value.courses, course, on) }),
      })),
    },
    {
      key: 'cuisine',
      label: 'Cuisine',
      options: also(CUISINES, value.cuisines).map((cuisine) => ({
        key: `cuisine:${cuisine}`,
        label: cuisine,
        on: value.cuisines.includes(cuisine),
        set: (on: boolean) => ({ ...value, cuisines: toggled(value.cuisines, cuisine, on) }),
      })),
    },
    {
      key: 'method',
      label: 'Method',
      options: also(METHODS, value.methods).map((method) => ({
        key: `method:${method}`,
        label: method,
        on: value.methods.includes(method),
        set: (on: boolean) => ({ ...value, methods: toggled(value.methods, method, on) }),
      })),
    },
    ...(list ?? [])
      .map((g) => ({
        key: g.group,
        label: TAG_GROUP_LABELS[g.group],
        options: g.tags
          .filter((t) => t.dishCount > 0 || value.tags.includes(t.id))
          .map((tag) => ({
            key: `tag:${tag.id}`,
            label: tag.name,
            count: tag.dishCount,
            on: value.tags.includes(tag.id),
            set: (on: boolean) => ({ ...value, tags: toggled(value.tags, tag.id, on) }),
          })),
      }))
      .filter((row) => row.options.length > 0),
    {
      key: 'diets',
      label: 'Diets',
      options: DIETS.map((diet) => ({
        key: `diet:${diet}`,
        label: diet,
        on: value.diets.includes(diet),
        set: (on: boolean) => ({ ...value, diets: toggled(value.diets, diet, on) }),
      })),
    },
  ];
}

/** How many are offered at most while typing (design section 5, Tags, Finding dishes). */
const OFFERED_MAX = 8;

/** Those the typed text could mean and that are not on yet. */
export function offeredFor(rows: FilterRow[], q: string): FilterOption[] {
  return rows
    .flatMap((row) => row.options)
    .filter((option) => !option.on && meantBy(option.label, q))
    .slice(0, OFFERED_MAX);
}

const chips = (
  options: FilterOption[],
  onChange: (next: FilterChoice) => void,
  withCount: boolean,
) =>
  options.map((option) => (
    <ToggleChip key={option.key} pressed={option.on} onChange={(on) => onChange(option.set(on))}>
      {option.label}
      {withCount && option.count !== undefined && <span className="cp-muted"> {option.count}</span>}
    </ToggleChip>
  ));

/** Under the search field while it is typed in: the tags its text could mean, each to switch on. */
export function FilterOffered({
  options,
  onPick,
}: {
  options: FilterOption[];
  onPick: (next: FilterChoice) => void;
}) {
  if (options.length === 0) return null;
  return (
    <div className="dishes__picker" role="group" aria-labelledby="dishes-offered">
      <span id="dishes-offered" className="cp-field__label">
        Tags
      </span>
      <div className="dishes__chips">{chips(options, onPick, true)}</div>
    </div>
  );
}

/** What is on: each a switch that turns it off, and Clear. */
export function FilterChosen({
  rows,
  onChange,
}: {
  rows: FilterRow[];
  onChange: (next: FilterChoice) => void;
}) {
  const on = rows.flatMap((row) => row.options).filter((option) => option.on);
  if (on.length === 0) return null;
  return (
    <div className="dishes__picker" role="group" aria-labelledby="dishes-chosen">
      <span id="dishes-chosen" className="cp-field__label">
        Showing only
      </span>
      <div className="dishes__chips">
        {chips(on, onChange, false)}
        <Button size="sm" variant="quiet" onClick={() => onChange(NO_FILTER)}>
          Clear
        </Button>
      </div>
    </div>
  );
}

/** The whole list, behind one line. */
export function DishFilter({
  open,
  onToggle,
  rows,
  count,
  onChange,
}: {
  open: boolean;
  onToggle: (next: boolean) => void;
  rows: FilterRow[];
  /** How many are on. */
  count: number;
  onChange: (next: FilterChoice) => void;
}) {
  return (
    <Disclosure
      open={open}
      onToggle={onToggle}
      summary={
        <>
          Filter
          <span className="cp-muted dish-form__details-summary">
            {count > 0 ? `${count} on` : 'By course, cuisine, method, tag or diet'}
          </span>
        </>
      }
    >
      <div className="dish-form__details">
        {rows.map((row) => (
          <div
            key={row.key}
            className="cp-field"
            role="group"
            aria-labelledby={`dish-filter-${row.key}`}
          >
            <span id={`dish-filter-${row.key}`} className="cp-field__label">
              {row.label}
            </span>
            <div className="dishes__chips">{chips(row.options, onChange, true)}</div>
          </div>
        ))}
        {count > 0 && (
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
