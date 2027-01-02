/**
 * Add from the day (design 6.1). On a phone the "+" in a day's header opens a
 * search dialog for that day, so the list does not shift and more results fit.
 * Results are dishes whose name contains the text (names starting with it
 * first, then most recently cooked); the last row creates a new dish by name.
 * Under it, "Not cooking?" sets the day's note (leftovers, dining out, or anything else).
 *
 * On desktop the "+" picks the day for the recipe box instead (RecipeBox.tsx),
 * which follows the same rules with the parts exported from here: the search
 * (`useDishSearch`), the add (`useAddToDay`), "On this day" and "Not cooking?".
 */
import { useEffect, useRef, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { formatAgo } from '../../../shared/dates';
import { matchesQuery, normalizeDishName } from '../../../shared/rules';
import {
  DAY_NOTE_MAX,
  type IsoDate,
  type PutControl,
  type SuggestionPart,
} from '../../../shared/types';
import { errorMessage, queryKeys, useApi, useApiMutation } from '../../api';
import { useSession } from '../../app/session';
import { useSearchReport, useUsage } from '../../app/usage';
import {
  Button,
  Dialog,
  ErrorState,
  FoundIngredients,
  IconButton,
  PhotoTile,
  ResultLine,
  SearchBox,
  TextField,
  useDebouncedCallback,
  type SearchResult,
} from '../../ui';

const MAX_RESULTS = 12;

/**
 * The quick picks in the "Not cooking?" row (design 6.1), each with the
 * optional detail offered right after it ("Leftovers: Lasagna").
 */
const QUICK_NOTES = [
  { text: 'Leftovers', detail: 'Leftovers of what?', example: 'Lasagna' },
  { text: 'Dining out', detail: 'Where?', example: 'Thai place' },
] as const;
type QuickNote = (typeof QUICK_NOTES)[number];

/** What to put on the day: a dish there is, or a new one by name. */
export type AddChoice = { kind: 'existing'; dishId: string } | { kind: 'new'; name: string };

/**
 * The "+" on a day (design 6.1). On a phone it opens the day's search dialog;
 * on desktop (`picks`) it picks the day for the recipe box to add to.
 */
export function AddDishButton({
  dayLabel,
  onOpen,
  picks = false,
}: {
  dayLabel: string;
  onOpen: () => void;
  picks?: boolean;
}) {
  const label = `Add a dish to ${dayLabel}`;
  if (picks)
    return <IconButton icon="plus" label={label} size="sm" tone="outlined" onClick={onOpen} />;
  return <IconButton icon="plus" label={label} aria-haspopup="dialog" onClick={onOpen} />;
}

/**
 * The search of "Add from the day": the field's text, and the dishes whose
 * name contains it, names starting with it first, then most recently cooked,
 * then those found by a tag or detail (design section 5, Tags), then those
 * found by an ingredient (Search by ingredient), archived dishes last (design
 * 6.1). `scope` is what the search is for (a
 * day): the field starts empty again when it changes.
 */
export function useDishSearch(scope = '') {
  const api = useApi();
  const [state, setState] = useState({ scope, text: '', query: '' });
  const { text, query } = state.scope === scope ? state : { text: '', query: '' };
  const debounced = useDebouncedCallback(
    (forScope: string, next: string) =>
      setState((s) => (s.scope === forScope ? { ...s, query: next } : s)),
    120,
  );
  const q = text.trim();

  const search = useQuery({
    // Archived dishes come last, marked, and picking one restores it (design 6.1).
    queryKey: queryKeys.dishes(query, 'relevance', 'last'),
    queryFn: () => api.dishes.list({ q: query, sort: 'relevance', archived: 'last' }),
    enabled: query !== '',
    placeholderData: keepPreviousData,
  });

  // Results fetched for an earlier, shorter text are still right once filtered
  // by the current text; the "new dish" row waits until the search has caught up.
  const settled = q !== '' && query === q && !search.isPlaceholderData && search.isSuccess;
  // (Only by name: a dish found by a tag, a detail or an ingredient shows once the search
  // has caught up, since the page cannot tell which those are. Design section 5, Tags,
  // Finding dishes.)
  const dishes =
    q === ''
      ? []
      : settled
        ? search.data
        : (search.data ?? []).filter((d) => matchesQuery(d.name, q));
  /** A dish with exactly this name exists, so the text is not offered as a new dish. */
  const exists = (search.data ?? []).some(
    (d) => normalizeDishName(d.name) === normalizeDishName(q),
  );

  return {
    text,
    /** The text, trimmed. */
    q,
    dishes,
    settled,
    exists,
    setText: (value: string) => {
      const next = value.trim();
      if (next === '') debounced.cancel();
      else debounced.call(scope, next);
      setState((s) => ({
        scope,
        text: value,
        query: next === '' || s.scope !== scope ? '' : s.query,
      }));
    },
    clear: () => {
      debounced.cancel();
      setState({ scope, text: '', query: '' });
    },
  };
}

/**
 * Putting a dish on `date`, last (design 6.1): one there is, or a new one
 * created with only its name. Adding an archived dish restores it (the server
 * does). `onAdded` runs after each add.
 *
 * `choose` is told which control was pressed, for the usage log (design
 * section 5): the page reports it with an action id, and the same id goes
 * with the request that adds the cook. For a suggested dish it is also told
 * which part gave the dish its reason.
 */
export function useAddToDay(date: IsoDate | null, onAdded?: () => void) {
  const api = useApi();
  const { track, newActionId } = useUsage();
  const add = useApiMutation({
    mutationFn: async ({
      pick,
      date,
      control,
      suggested,
    }: {
      pick: AddChoice;
      date: IsoDate;
      control: PutControl;
      suggested?: SuggestionPart;
    }) => {
      const dishId =
        pick.kind === 'existing' ? pick.dishId : (await api.dishes.create({ name: pick.name })).id;
      const actionId = newActionId();
      track(
        'dish_put_on_day',
        { dishId, planDate: date },
        { control, ...(suggested && { suggested }) },
        actionId,
      );
      return api.cooks.create({ dishId, date }, actionId);
    },
    onSuccess: () => onAdded?.(),
  });
  const pending = add.isPending ? add.variables : undefined;
  return {
    choose: (
      pick: AddChoice,
      control: PutControl = pick.kind === 'new' ? 'new_dish' : 'search_result',
      suggested?: SuggestionPart,
    ) => {
      if (date === null) return;
      // The same dish pressed twice is one add. Another dish does not wait: an
      // add stays pending until the whole page has refreshed, and a press in
      // that time must not be lost.
      if (pending && pending.date === date && samePick(pending.pick, pick)) return;
      add.mutate({ pick, date, control, suggested });
    },
    isPending: add.isPending,
    /** The id of the existing dish being added right now, if any. */
    adding: pending?.pick.kind === 'existing' ? pending.pick.dishId : null,
    /** The last add to this day failed. */
    isError: add.isError && add.variables?.date === date,
    error: add.error,
    reset: add.reset,
  };
}

const samePick = (a: AddChoice, b: AddChoice) =>
  a.kind === 'existing'
    ? b.kind === 'existing' && a.dishId === b.dishId
    : b.kind === 'new' && normalizeDishName(a.name) === normalizeDishName(b.name);

/** What is already on the day, in order, its note last: "On this day: Burgers". */
export function OnThisDay({
  dishesOnDay,
  note,
}: {
  dishesOnDay: { id: string; name: string }[];
  note: string | null;
}) {
  const onDay = [...dishesOnDay.map((d) => d.name), ...(note ? [note] : [])];
  return (
    <p className="cp-muted" aria-live="polite">
      {onDay.length > 0 ? `On this day: ${onDay.join(', ')}` : 'Nothing planned yet'}
    </p>
  );
}

/** The search dialog for one day. It stays open after each add, for another dish. */
export function AddDishDialog({
  open,
  date,
  dayLabel,
  dishesOnDay,
  note,
  editNote = false,
  onClose,
}: {
  open: boolean;
  date: IsoDate;
  dayLabel: string;
  /** What is already planned that day, in order. */
  dishesOnDay: { id: string; name: string }[];
  /** The day's note, if any. */
  note: string | null;
  /** Open with the note field already open (a day note's Edit). */
  editNote?: boolean;
  onClose: () => void;
}) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={`Add a dish to ${dayLabel}`}
      placement="top"
      footer={
        <Button variant="primary" onClick={onClose}>
          Done
        </Button>
      }
    >
      <AddDishSearch
        date={date}
        dayLabel={dayLabel}
        dishesOnDay={dishesOnDay}
        note={note}
        autoFocus={!editNote}
        onClose={onClose}
      />
      <DayNoteRow date={date} dayLabel={dayLabel} note={note} startEditing={editNote} />
    </Dialog>
  );
}

function AddDishSearch({
  date,
  dayLabel,
  dishesOnDay,
  note,
  autoFocus,
  onClose,
}: {
  date: IsoDate;
  dayLabel: string;
  dishesOnDay: { id: string; name: string }[];
  note: string | null;
  autoFocus: boolean;
  onClose: () => void;
}) {
  const dishIdsOnDay = new Set(dishesOnDay.map((d) => d.id));
  const { today } = useSession();
  const search = useDishSearch();
  const add = useAddToDay(date, search.clear);
  const { q, settled, exists } = search;
  // How many were found, never the words (design section 5, Usage log).
  useSearchReport(q, settled ? search.dishes : undefined, { planDate: date });
  const dishes = search.dishes.slice(0, MAX_RESULTS);
  const choose = add.choose;

  const results: SearchResult[] = dishes.map((d) => {
    const already = dishIdsOnDay.has(d.id);
    const average = d.stats.average?.toFixed(1);
    const last = d.stats.lastCooked ? formatAgo(d.stats.lastCooked, today) : 'never cooked';
    const stats = average ? `${average} · ${last}` : last;
    return {
      key: d.id,
      disabled: already,
      onPick: () => choose({ kind: 'existing', dishId: d.id }),
      content: (
        <ResultLine
          media={<PhotoTile photo={d.cover} name={d.name} variant="thumb" />}
          title={d.name}
          meta={
            already ? (
              'already on this day'
            ) : d.foundIn.length > 0 ? (
              // Found by an ingredient: the line says which (design section 5, Search by ingredient).
              <>
                {d.archived && 'Archived · '}
                <FoundIngredients items={d.foundIn} />
              </>
            ) : d.archived ? (
              `Archived · ${stats}`
            ) : (
              stats
            )
          }
        />
      ),
    };
  });
  if (settled && !exists) {
    results.push({
      key: '__new__',
      onPick: () => choose({ kind: 'new', name: q }),
      content: <ResultLine icon="plus" title={`Add "${q}" as a new dish`} />,
    });
  }

  return (
    <div className="plan-add">
      <SearchBox
        label={`Find or add a dish for ${dayLabel}`}
        placeholder="Find or add a dish"
        value={search.text}
        autoFocus={autoFocus}
        busy={add.isPending || (q !== '' && !settled)}
        results={results}
        onChange={(v) => {
          if (add.isError) add.reset();
          search.setText(v);
        }}
        onDismiss={onClose}
        dismissOnBlur={false}
      />
      {add.isError && <ErrorState message={errorMessage(add.error)} />}
      <OnThisDay dishesOnDay={dishesOnDay} note={note} />
    </div>
  );
}

/**
 * The "Not cooking?" row (design 6.1): quick picks that set the day's note at once,
 * then offer an optional detail, or a field for any other text. With a note
 * already there: Edit and Remove.
 */
export function DayNoteRow({
  date,
  dayLabel,
  note,
  startEditing,
}: {
  date: IsoDate;
  dayLabel: string;
  note: string | null;
  startEditing: boolean;
}) {
  const api = useApi();
  const [editing, setEditing] = useState(startEditing);
  const [draft, setDraft] = useState(note ?? '');
  // The quick pick just made, while its detail field is offered.
  const [detailFor, setDetailFor] = useState<QuickNote | null>(null);
  const [detail, setDetail] = useState('');
  // Opened from the note's Edit: the native dialog focuses its first field
  // (the search) as it opens, after this effect, so take focus back just after.
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (!startEditing) return;
    const timer = setTimeout(() => form.current?.querySelector('input')?.select());
    return () => clearTimeout(timer);
  }, [startEditing]);
  const save = useApiMutation({
    // Empty text removes the note (the contract's DayNoteSet).
    mutationFn: (text: string) => api.days.setNote(date, { text }),
    onSuccess: () => setEditing(false),
  });
  const set = (text: string, then?: () => void) => {
    // The same change pressed twice is one change. A different one does not
    // wait for the page to finish refreshing after the last (Remove, then a pick).
    if (save.isPending && save.variables === text) return;
    save.reset();
    setDetailFor(null);
    save.mutate(text, { onSuccess: then });
  };
  const error = save.isError ? errorMessage(save.error) : null;

  if (editing) {
    return (
      <form
        ref={form}
        className="plan-note plan-note--editing"
        onSubmit={(e) => {
          e.preventDefault();
          set(draft.trim());
        }}
      >
        <TextField
          label={`Note for ${dayLabel}`}
          placeholder="Leftovers, dining out, Grandma visiting…"
          value={draft}
          maxLength={DAY_NOTE_MAX}
          autoFocus
          error={error}
          onChange={(e) => setDraft(e.target.value)}
        />
        <div className="plan-note__actions">
          <Button
            variant="quiet"
            size="sm"
            disabled={save.isPending}
            onClick={() => {
              save.reset();
              setDraft(note ?? '');
              setEditing(false);
            }}
          >
            Cancel
          </Button>
          <Button type="submit" variant="primary" size="sm" busy={save.isPending}>
            Save note
          </Button>
        </div>
      </form>
    );
  }

  return (
    <div className="plan-note">
      <div className="plan-note__row">
        {note ? (
          <>
            <span className="plan-note__label">Not cooking?</span>
            <span className="plan-note__text">{note}</span>
            <span className="plan-note__actions">
              <Button
                size="sm"
                icon="edit"
                onClick={() => {
                  save.reset();
                  setDetailFor(null);
                  setDraft(note);
                  setEditing(true);
                }}
              >
                Edit
              </Button>
              <Button size="sm" icon="trash" busy={save.isPending} onClick={() => set('')}>
                Remove
              </Button>
            </span>
          </>
        ) : (
          <>
            <span className="plan-note__label">Not cooking?</span>
            {QUICK_NOTES.map((quick) => (
              <Button
                key={quick.text}
                size="sm"
                busy={save.isPending && save.variables === quick.text}
                onClick={() =>
                  set(quick.text, () => {
                    setDetail('');
                    setDetailFor(quick);
                  })
                }
              >
                {quick.text}
              </Button>
            ))}
            <Button
              size="sm"
              icon="edit"
              onClick={() => {
                save.reset();
                setDraft('');
                setEditing(true);
              }}
            >
              Add a note
            </Button>
          </>
        )}
      </div>
      {detailFor && note === detailFor.text && (
        <form
          className="plan-note__detail"
          onSubmit={(e) => {
            e.preventDefault();
            const more = detail.trim();
            if (!more) setDetailFor(null);
            else set(`${detailFor.text}: ${more}`);
          }}
        >
          <TextField
            label={`${detailFor.detail} (optional)`}
            placeholder={detailFor.example}
            value={detail}
            maxLength={DAY_NOTE_MAX - detailFor.text.length - 2}
            autoFocus
            onChange={(e) => setDetail(e.target.value)}
          />
          <Button type="submit" busy={save.isPending}>
            Add
          </Button>
        </form>
      )}
      {error && <ErrorState message={error} />}
    </div>
  );
}
