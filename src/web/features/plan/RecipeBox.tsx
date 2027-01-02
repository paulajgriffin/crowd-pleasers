/**
 * The recipe box of the desktop Plan (design 6.1): every dish that could go on
 * a day, beside the days. A click on a dish always opens its dish page; a dish
 * can be dragged onto any day at any time.
 *
 * The suggested dishes come first (design section 5, Suggestions): one ranked
 * list of dish rows, each with its reason as its line, six showing and the
 * rest behind "N more suggested". The other dishes follow, newest added
 * first, as cards. A search replaces both lists.
 *
 * Nothing is being added to until a day is picked with its "+". Then the box
 * does what the phone's add dialog does (AddDish.tsx), in place: each dish
 * gets an Add button, the search adds the first result on Enter and offers the
 * text as a new dish, and "On this day" and "Not cooking?" sit under the field.
 */
import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  daysBetween,
  formatFullDate,
  formatMonthDay,
  formatWeekday,
  formatWeekdayLong,
} from '../../../shared/dates';
import { suggestionLine } from '../../../shared/suggestions';
import {
  SUGGESTIONS_MAX,
  type DishListItem,
  type IsoDate,
  type PlanDay,
  type SuggestedDish,
} from '../../../shared/types';
import { errorMessage, queryKeys, useApi } from '../../api';
import { paths } from '../../app/paths';
import { useSession } from '../../app/session';
import { useSearchReport } from '../../app/usage';
import {
  AddButton,
  AddSlot,
  ButtonLink,
  ErrorState,
  FoundIngredients,
  Loading,
  Picked,
  RecipeBox,
  RecipeBoxDish,
  Score,
  useRecipeBoxForm,
} from '../../ui';
import { DayNoteRow, OnThisDay, useAddToDay, useDishSearch } from './AddDish';
import type { PlanDrag } from './drag';

/** What picked the day: its "+" (the search takes focus) or its note's Edit (the note field opens). */
export interface PickIntent {
  /** Counts picks, so the same day picked again still takes focus. 0: not picked from this page. */
  n: number;
  date: IsoDate | null;
  what: 'dish' | 'note';
}

/** Last cooked dates older than this are shown with their year. */
const SHOW_YEAR_AFTER_DAYS = 300;

/** How many suggested dishes show before "N more suggested" (design 6.1). */
const SUGGESTED_SHOWN = 6;

/**
 * A suggested dish that has just been put on a day: it holds its place in the
 * list, so that the row under the pointer does not vanish (design section 5,
 * Following the plan). The dish as it was suggested, where it was in the
 * list, and the day it went on.
 */
interface HeldRow {
  dish: SuggestedDish;
  index: number;
  date: IsoDate;
}

export function PlanRecipeBox({
  picked,
  dayLabel,
  intent,
  plannedOn,
  drag,
  onDone,
}: {
  /** The day picked with its "+", or null while browsing. */
  picked: PlanDay | null;
  /** "Saturday, Nov 28", with its holiday if any; used in labels. */
  dayLabel: string;
  intent: PickIntent;
  /** For each dish on a day from today onward, the first such day. */
  plannedOn: Map<string, IsoDate>;
  drag: PlanDrag;
  onDone: () => void;
}) {
  const api = useApi();
  const { today } = useSession();
  const form = useRecipeBoxForm();
  const date = picked?.date ?? null;
  // A newly picked day starts with an empty field, as its dialog did.
  const search = useDishSearch(date ?? '');
  const add = useAddToDay(date, search.clear);
  const input = useRef<HTMLInputElement>(null);

  // "+" puts the cursor in the search, ready to type, as the dialog did.
  useEffect(() => {
    if (intent.n > 0 && intent.what === 'dish') input.current?.focus({ preventScroll: true });
  }, [intent.n, intent.what]);

  const all = useQuery({
    // The Dishes list's default order (design 6.4): newest added first.
    queryKey: queryKeys.dishes('', 'added', 'hide'),
    queryFn: () => api.dishes.list({ sort: 'added', archived: 'hide' }),
  });
  // Worked out again whenever the plan changes: every change refreshes every query.
  const suggestions = useQuery({
    queryKey: queryKeys.suggestions,
    queryFn: () => api.suggestions.get(),
  });
  // "N more suggested" stays open until the Plan is left.
  const [showAll, setShowAll] = useState(false);
  // The rows held in place. They are let go of when the picked day is done
  // with (Done, Escape, another day), and for a dish dragged with no day
  // picked, when a day is next picked: so they are kept for one `date` only.
  const [holding, setHolding] = useState<{ scope: IsoDate | null; rows: HeldRow[] }>({
    scope: date,
    rows: [],
  });
  const held = holding.scope === date ? holding.rows : [];
  const hold = (row: HeldRow) =>
    setHolding((h) => {
      const rows = h.scope === date ? h.rows.filter((r) => r.dish.id !== row.dish.id) : [];
      return { scope: date, rows: [...rows, row] };
    });

  const searching = search.q !== '';
  // The suggested dishes as the server has them now, with each held row back
  // in its place: the others are worked out again around it.
  const answer = suggestions.data?.dishes ?? [];
  const answered = new Map(answer.map((d) => [d.id, d]));
  const heldIds = new Set(held.map((h) => h.dish.id));
  const suggested: { dish: SuggestedDish; held?: HeldRow }[] = answer
    .filter((d) => !heldIds.has(d.id))
    .map((dish) => ({ dish }));
  for (const row of [...held].sort((a, b) => a.index - b.index)) {
    // Until the server's answer has caught up, and if the dish comes off its
    // day again, the dish is still a suggested one: it shows its reason.
    const live = answered.get(row.dish.id);
    const item = live ? { dish: live } : { dish: row.dish, held: row };
    suggested.splice(Math.min(row.index, suggested.length), 0, item);
  }
  suggested.length = Math.min(suggested.length, SUGGESTIONS_MAX);
  const suggestedIds = new Set(suggested.map((s) => s.dish.id));

  // Under the suggested dishes, every other dish; a search replaces both lists.
  // Both lists come in together, so the dishes do not jump when the second arrives.
  const loading = !searching && (all.isPending || suggestions.isPending);
  const dishes = searching
    ? search.dishes
    : loading
      ? []
      : (all.data ?? []).filter((d) => !suggestedIds.has(d.id));
  const showSuggested = !searching && !loading && suggested.length > 0;
  // How many were found, never the words (design section 5, Usage log).
  useSearchReport(search.q, search.settled ? search.dishes : undefined, { planDate: date });
  const onDay = new Set(picked?.cooks.map((c) => c.dish.id));
  const canAddNew = picked != null && search.settled && !search.exists;
  const dayNameShort = picked ? formatWeekdayLong(picked.date) : '';

  let after: React.ReactNode = null;
  if (searching) {
    after = (
      <>
        {search.settled && dishes.length === 0 && (
          <p className="cp-muted">No dishes match “{search.q}”.</p>
        )}
        {canAddNew && (
          <AddSlot onClick={() => add.choose({ kind: 'new', name: search.q })}>
            Add "{search.q}" as a new dish
          </AddSlot>
        )}
      </>
    );
  } else if (loading) {
    after = <Loading />;
  } else if (all.isError) {
    after = <ErrorState message={errorMessage(all.error)} onRetry={() => all.refetch()} />;
  } else if (all.data?.length === 0) {
    after = (
      <>
        <p className="cp-muted">No dishes yet.</p>
        <ButtonLink to={paths.dishNew()} icon="plus">
          New dish
        </ButtonLink>
      </>
    );
  }

  return (
    <RecipeBox
      title="What could go on the plan"
      adding={
        picked
          ? { day: `${formatWeekdayLong(picked.date)}, ${formatMonthDay(picked.date)}`, onDone }
          : undefined
      }
      hint={
        picked
          ? `Add puts a dish on ${dayNameShort}. Clicking a dish opens it.`
          : 'Drag a dish onto a day, or pick a day with its + to add to it.'
      }
      search={{
        value: search.text,
        onChange: (v) => {
          if (add.isError) add.reset();
          search.setText(v);
        },
        label: picked ? `Find or add a dish for ${dayLabel}` : 'Search your dishes',
        placeholder: 'Search your dishes',
        busy: add.isPending || (searching && !search.settled),
        // Enter adds the first result that is not on the day yet, else the text as a new dish.
        onEnter: picked
          ? () => {
              if (!searching) return;
              const first = dishes.find((d) => !onDay.has(d.id));
              if (first) add.choose({ kind: 'existing', dishId: first.id });
              else if (canAddNew) add.choose({ kind: 'new', name: search.q });
            }
          : undefined,
      }}
      searchRef={input}
      extra={
        picked && (
          <div className="plan-box-day">
            {add.isError && <ErrorState message={errorMessage(add.error)} />}
            <OnThisDay dishesOnDay={picked.cooks.map((c) => c.dish)} note={picked.note} />
            <DayNoteRow
              key={`${picked.date}:${intent.what}:${intent.n}`}
              date={picked.date}
              dayLabel={dayLabel}
              note={picked.note}
              startEditing={intent.what === 'note' && intent.date === picked.date}
            />
          </div>
        )
      }
      first={
        showSuggested
          ? {
              heading: 'Suggested',
              note: 'For the week ahead',
              children: suggested
                .slice(0, showAll ? suggested.length : SUGGESTED_SHOWN)
                .map((s, index) => item(s.dish, { suggested: { index, held: s.held } })),
              more:
                !showAll && suggested.length > SUGGESTED_SHOWN
                  ? {
                      label: `${suggested.length - SUGGESTED_SHOWN} more suggested`,
                      onClick: () => setShowAll(true),
                    }
                  : undefined,
            }
          : undefined
      }
      heading={
        searching
          ? 'Search results'
          : !showSuggested
            ? 'All dishes'
            : dishes.length > 0
              ? 'Other dishes'
              : undefined
      }
      note={searching ? undefined : 'Newest first'}
      form={form}
      after={after}
    >
      {dishes.map((d) => item(d))}
    </RecipeBox>
  );

  /**
   * One dish in the box. A suggested dish is always a row, with its reason as
   * its line; one held in place after it was put on a day is dimmed and says
   * the day, like any dish already planned.
   */
  function item(
    d: DishListItem | SuggestedDish,
    { suggested }: { suggested?: { index: number; held?: HeldRow } } = {},
  ) {
    const added = onDay.has(d.id);
    // A held row's day, until the plan has caught up with the change.
    const planned = plannedOn.get(d.id) ?? suggested?.held?.date;
    // The reason shows while the dish is a suggested one: not once it is on a day.
    const reason = suggested && !planned && 'reason' in d ? d.reason : null;
    /** The row holds this place from now on, wherever the dish goes in the answer. */
    const holdOn = (to: IsoDate) => {
      if (suggested && 'reason' in d) hold({ dish: d, index: suggested.index, date: to });
    };
    return (
      <RecipeBoxDish
        key={d.id}
        form={suggested ? 'list' : form}
        dish={d}
        to={paths.dish(d.id)}
        meta={
          reason ? (
            <SuggestedMeta dish={d} reason={reason} today={today} />
          ) : (
            <BoxMeta dish={d} plannedOn={planned} today={today} />
          )
        }
        dimmed={planned != null}
        // In the narrower window's list, Add leaves a suggested row's line about
        // half the box: there it is one line, cut short (design 6.1).
        oneLine={suggested != null && form === 'list' && picked != null}
        action={
          picked ? (
            <AddButton
              added={added}
              busy={add.isPending && add.adding === d.id}
              label={`${added ? 'Added' : 'Add'} ${d.name}`}
              onAdd={() => {
                holdOn(picked.date);
                add.choose(
                  { kind: 'existing', dishId: d.id },
                  searching ? 'search_result' : 'box_add',
                  // The usage log is told which part gave a suggested dish its reason.
                  reason?.part,
                );
              }}
            />
          ) : undefined
        }
        draggable
        data-dish-id={d.id}
        data-suggested={reason?.part}
        data-dragging={
          (drag.dragging?.kind === 'dish' && drag.dragging.dish.id === d.id) || undefined
        }
        onDragStart={(e) => {
          e.dataTransfer.effectAllowed = 'copy';
          e.dataTransfer.setData('text/plain', d.name);
          e.dataTransfer.setDragImage(e.currentTarget, 24, 24);
          drag.start({
            kind: 'dish',
            dish: {
              id: d.id,
              name: d.name,
              cover: d.cover,
              siteIcon: d.siteIcon,
              needsDetails: d.needsDetails,
            },
            suggested: reason?.part,
            onDropped: holdOn,
          });
        }}
        onDragEnd={drag.end}
      />
    );
  }
}

/**
 * A suggested dish's line: its reason (design section 5, The reason), in
 * place of its average and when it was last cooked. Each shared food is
 * picked out, and a liked and rested dish's average is drawn as a score.
 */
function SuggestedMeta({
  dish,
  reason,
  today,
}: {
  dish: DishListItem;
  reason: SuggestedDish['reason'];
  today: IsoDate;
}) {
  const line = suggestionLine(reason, today, dish.stats.average);
  return (
    <>
      {line.average != null && (
        <Score average={line.average} count={dish.stats.ratingCount} showCount={false} />
      )}
      <span>
        {line.words.map((word, i) =>
          typeof word === 'string' ? word : <Picked key={i}>{word.food}</Picked>,
        )}
      </span>
    </>
  );
}

/**
 * The line under a dish's name: the day it is already on, else its dish
 * average and when it was last cooked, else "Never made". A dish a search
 * found by an ingredient shows that ingredient in place of its average and
 * last cooked, after the day it is on (design section 5, Search by ingredient).
 */
function BoxMeta({
  dish,
  plannedOn,
  today,
}: {
  dish: DishListItem;
  plannedOn: IsoDate | undefined;
  today: IsoDate;
}) {
  const { stats } = dish;
  const archived = dish.archived ? <span>Archived</span> : null;
  // Found by an ingredient: the line says which, so that a dish whose name
  // does not have the word says why it came up.
  const found = dish.foundIn.length > 0 ? <FoundIngredients items={dish.foundIn} /> : null;
  if (plannedOn) {
    return (
      <>
        {archived}
        <span>
          On {formatWeekday(plannedOn)}, {formatMonthDay(plannedOn)}
        </span>
        {found}
      </>
    );
  }
  if (found) {
    return (
      <>
        {archived}
        {found}
      </>
    );
  }
  if (stats.timesCooked === 0 || !stats.lastCooked) {
    return (
      <>
        {archived}
        <span>Never made</span>
      </>
    );
  }
  const last =
    daysBetween(stats.lastCooked, today) > SHOW_YEAR_AFTER_DAYS
      ? formatFullDate(stats.lastCooked)
      : formatMonthDay(stats.lastCooked);
  return (
    <>
      {archived}
      {stats.average != null ? (
        <Score average={stats.average} count={stats.ratingCount} showCount={false} />
      ) : (
        <span>Made {stats.timesCooked}×</span>
      )}
      <span>{last}</span>
    </>
  );
}
