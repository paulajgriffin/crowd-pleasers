/**
 * The dish form's details (design 6.6, Details; section 5, Dish details):
 * course, cuisine, method, diets, total time, hands-on time, author and
 * description, tucked under one line so the form keeps its everyday length,
 * in the order the dish page shows them.
 *
 * The form keeps only what the person changed (`DetailEdits`). What they left
 * alone stays as the dish stores it, or as the app works it out.
 */
import { CUISINES, METHODS, formatMinutes, parseMinutes } from '../../../shared/details';
import type { DetailChanges } from '../../../shared/details';
import { COURSES, DIETS, type Course, type Diet, type DishDetails } from '../../../shared/types';
import { Disclosure, Select, TextArea, TextField, ToggleChip } from '../../ui';

/** What the person changed on the form: choices as values, typed fields as their text. */
export interface DetailEdits {
  course?: Course | null;
  diets?: Diet[];
  cuisine?: string;
  method?: string;
  total?: string;
  handsOn?: string;
  author?: string;
  description?: string;
}

export const TOTAL_TIME_FIELD = 'dish-form-total-time';
export const HANDS_ON_FIELD = 'dish-form-hands-on-time';
const TIME_ERROR = 'Write a time like 45 min or 1 hr 30 min.';

const words = (text: string) =>
  text
    .split(',')
    .map((word) => word.replace(/\s+/g, ' ').trim())
    .filter((word) => word !== '');

/** A typed time that is not empty and cannot be read. */
const unreadable = (text: string | undefined) =>
  text !== undefined && text.trim() !== '' && parseMinutes(text) === null;

/** The time fields Save has to refuse, with what to say at each. */
export function detailErrors(edits: DetailEdits): { total?: string; handsOn?: string } {
  return {
    ...(unreadable(edits.total) ? { total: TIME_ERROR } : {}),
    ...(unreadable(edits.handsOn) ? { handsOn: TIME_ERROR } : {}),
  };
}

/** The edits as changes to store: lists split at commas, times in minutes. */
export function detailChangesOf(edits: DetailEdits): DetailChanges {
  const out: DetailChanges = {};
  if (edits.course !== undefined) out.course = edits.course;
  if (edits.diets !== undefined) out.diets = edits.diets;
  if (edits.cuisine !== undefined) out.cuisine = words(edits.cuisine);
  if (edits.method !== undefined) out.method = words(edits.method);
  if (edits.total !== undefined) out.totalMinutes = parseMinutes(edits.total);
  if (edits.handsOn !== undefined) out.handsOnMinutes = parseMinutes(edits.handsOn);
  if (edits.author !== undefined) out.author = edits.author;
  if (edits.description !== undefined) out.description = edits.description;
  return out;
}

/** The details in one line, for the closed section: "Main · Italian · 45 min". */
export function detailSummary(details: DishDetails): string {
  return [
    details.course,
    ...details.cuisine,
    ...details.method,
    ...details.diets,
    details.totalMinutes !== null ? formatMinutes(details.totalMinutes) : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

const SUGGESTED = 'Suggested from the name. Change it if it is wrong.';

export function DishDetailFields({
  open,
  onToggle,
  shown,
  edits,
  onEdit,
  errors,
}: {
  open: boolean;
  onToggle: (next: boolean) => void;
  /** The details as they stand: stored, changed here, or worked out. */
  shown: DishDetails;
  edits: DetailEdits;
  onEdit: (changed: DetailEdits) => void;
  errors: { total?: string; handsOn?: string };
}) {
  const summary = detailSummary(shown);
  const suggested = (key: 'course' | 'cuisine' | 'method') =>
    shown.workedOut.includes(key) ? SUGGESTED : undefined;
  const minutes = (value: number | null) => (value !== null ? formatMinutes(value) : '');
  return (
    <Disclosure
      open={open}
      onToggle={onToggle}
      summary={
        <>
          Details
          <span className="cp-muted dish-form__details-summary">
            {summary || 'Course, cuisine, time and more'}
          </span>
        </>
      }
    >
      <div className="dish-form__details">
        <Select
          label="Course"
          value={shown.course ?? ''}
          hint={suggested('course')}
          options={[{ value: '', label: 'None' }, ...COURSES.map((c) => ({ value: c, label: c }))]}
          onChange={(e) => onEdit({ course: (e.target.value || null) as Course | null })}
        />
        <div className="dish-form__halves">
          <TextField
            label="Cuisine"
            autoComplete="off"
            placeholder={CUISINES.slice(0, 2).join(', ')}
            hint={suggested('cuisine')}
            value={edits.cuisine ?? shown.cuisine.join(', ')}
            onChange={(e) => onEdit({ cuisine: e.target.value })}
          />
          <TextField
            label="Method"
            autoComplete="off"
            placeholder={METHODS.slice(0, 2).join(', ')}
            hint={suggested('method')}
            value={edits.method ?? shown.method.join(', ')}
            onChange={(e) => onEdit({ method: e.target.value })}
          />
        </div>
        <div className="cp-field" role="group" aria-labelledby="dish-form-diets">
          <span id="dish-form-diets" className="cp-field__label">
            Diets
          </span>
          <div className="dish-form__diets">
            {DIETS.map((diet) => (
              <ToggleChip
                key={diet}
                pressed={shown.diets.includes(diet)}
                onChange={(on) =>
                  onEdit({
                    diets: DIETS.filter((d) => (d === diet ? on : shown.diets.includes(d))),
                  })
                }
              >
                {diet}
              </ToggleChip>
            ))}
          </div>
        </div>
        <TextArea
          label="Description"
          rows={2}
          value={edits.description ?? shown.description ?? ''}
          onChange={(e) => onEdit({ description: e.target.value })}
        />
        <div className="dish-form__halves">
          <TextField
            id={TOTAL_TIME_FIELD}
            label="Total time"
            autoComplete="off"
            placeholder="1 hr 30 min"
            error={errors.total}
            value={edits.total ?? minutes(shown.totalMinutes)}
            onChange={(e) => onEdit({ total: e.target.value })}
          />
          <TextField
            id={HANDS_ON_FIELD}
            label="Hands-on time"
            autoComplete="off"
            placeholder="20 min"
            error={errors.handsOn}
            value={edits.handsOn ?? minutes(shown.handsOnMinutes)}
            onChange={(e) => onEdit({ handsOn: e.target.value })}
          />
        </div>
        <TextField
          label="Author"
          autoComplete="off"
          value={edits.author ?? shown.author ?? ''}
          onChange={(e) => onEdit({ author: e.target.value })}
        />
      </div>
    </Disclosure>
  );
}
