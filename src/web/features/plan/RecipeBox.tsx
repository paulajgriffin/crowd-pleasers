/**
 * The recipe box of the desktop Plan (design 6.1): every dish that could go on
 * a day, newest added first, beside the days. A click on a dish always opens
 * its dish page; a dish can be dragged onto any day at any time.
 *
 * Nothing is being added to until a day is picked with its "+". Then the box
 * does what the phone's add dialog does (AddDish.tsx), in place: each dish
 * gets an Add button, the search adds the first result on Enter and offers the
 * text as a new dish, and "On this day" and "Not cooking?" sit under the field.
 */
import { useEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  daysBetween,
  formatFullDate,
  formatMonthDay,
  formatWeekday,
  formatWeekdayLong,
} from '../../../shared/dates';
import type { DishListItem, IsoDate, PlanDay } from '../../../shared/types';
import { errorMessage, queryKeys, useApi } from '../../api';
import { paths } from '../../app/paths';
import { useSession } from '../../app/session';
import { useSearchReport } from '../../app/usage';
import {
  AddButton,
  AddSlot,
  ButtonLink,
  ErrorState,
  Loading,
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

  const searching = search.q !== '';
  const dishes = searching ? search.dishes : (all.data ?? []);
  // How many were found, never the words (design section 5, Usage log).
  useSearchReport(search.q, search.settled ? search.dishes.length : undefined, { planDate: date });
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
  } else if (all.isPending) {
    after = <Loading />;
  } else if (all.isError) {
    after = <ErrorState message={errorMessage(all.error)} onRetry={() => all.refetch()} />;
  } else if (dishes.length === 0) {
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
      heading={searching ? 'Search results' : 'All dishes'}
      note={searching ? undefined : 'Newest first'}
      form={form}
      after={after}
    >
      {dishes.map((d) => {
        const added = onDay.has(d.id);
        const planned = plannedOn.get(d.id);
        return (
          <RecipeBoxDish
            key={d.id}
            form={form}
            dish={d}
            to={paths.dish(d.id)}
            meta={<BoxMeta dish={d} plannedOn={planned} today={today} />}
            dimmed={planned != null}
            action={
              picked ? (
                <AddButton
                  added={added}
                  busy={add.isPending && add.adding === d.id}
                  label={`${added ? 'Added' : 'Add'} ${d.name}`}
                  onAdd={() =>
                    add.choose(
                      { kind: 'existing', dishId: d.id },
                      searching ? 'search_result' : 'box_add',
                    )
                  }
                />
              ) : undefined
            }
            draggable
            data-dish-id={d.id}
            data-dragging={
              (drag.dragging?.kind === 'dish' && drag.dragging.dish.id === d.id) || undefined
            }
            onDragStart={(e) => {
              e.dataTransfer.effectAllowed = 'copy';
              e.dataTransfer.setData('text/plain', d.name);
              e.dataTransfer.setDragImage(e.currentTarget, 24, 24);
              drag.start({
                kind: 'dish',
                dish: { id: d.id, name: d.name, cover: d.cover, siteIcon: d.siteIcon },
              });
            }}
            onDragEnd={drag.end}
          />
        );
      })}
    </RecipeBox>
  );
}

/**
 * The line under a dish's name: the day it is already on, else its dish
 * average and when it was last cooked, else "Never made".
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
  if (plannedOn) {
    return (
      <>
        {archived}
        <span>
          On {formatWeekday(plannedOn)}, {formatMonthDay(plannedOn)}
        </span>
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
