/**
 * One day of the plan (design 6.1): its day note first, then its dishes, the
 * day-level Rate button (today only), on desktop Cook beside it, and "+".
 *
 * - `row`, the desktop worktop: the day beside its contents. The dishes are
 *   one meal card of equal rows, each with its name in full and its menu; "+"
 *   picks the day for the recipe box to add to.
 * - `list`, the phone: a block of dish cards; "+" opens the add dialog.
 */
import { dayState, formatMonthDay, formatWeekday, formatWeekdayLong } from '../../../shared/dates';
import { dayMarksText } from '../../../shared/holidays';
import { useState } from 'react';
import type { CookCard, IsoDate, PlanDay } from '../../../shared/types';
import { useSheetLink } from '../../app/navigation';
import { useDayMarks } from '../../app/preferences';
import { paths } from '../../app/paths';
import {
  AddSlot,
  Button,
  ButtonLink,
  DayMarks,
  DayNoteLine,
  DayPanel,
  DishCard,
  DishRow,
  IconButton,
  MealCard,
  Pill,
  Score,
} from '../../ui';
import { CookMenu } from '../cooks/CookMenu';
import { useRecipeCooks } from '../cooks/recipeCooks';
import { openCookTabs, type CookTabsResult } from './cookTabs';
import { AddDishButton, AddDishDialog } from './AddDish';
import { dropCheck, dropIndex, type PlanDrag } from './drag';
import { NoteMenu } from './NoteMenu';
import type { PhoneReorder } from './reorder';
import { noteIcon } from './noteIcon';

/** A day's name for labels: "Saturday, Nov 28", with its holiday or food day if shown. */
export function useDayLabel(): (date: IsoDate) => string {
  const marksOn = useDayMarks();
  return (date) => {
    const marksText = dayMarksText(marksOn(date));
    return `${formatWeekdayLong(date)}, ${formatMonthDay(date)}${marksText ? `, ${marksText}` : ''}`;
  };
}

export function PlanDayView({
  day,
  today,
  layout,
  drag,
  reorder,
  picked = false,
  onPick,
  onCooked,
}: {
  day: PlanDay;
  today: string;
  layout: 'row' | 'list';
  /** Drag-to-move, desktop only. */
  drag?: PlanDrag;
  /** Press and hold to move and reorder, phone list only. */
  reorder?: PhoneReorder;
  /** Desktop: this is the day the recipe box is adding to. */
  picked?: boolean;
  /** Desktop: pick this day, with its "+" (`dish`) or its note's Edit (`note`). */
  onPick?: (date: IsoDate, what: 'dish' | 'note') => void;
  /** Desktop: Cook was pressed on today; how many of its dishes' tabs the browser opened. */
  onCooked?: (result: CookTabsResult) => void;
}) {
  const [over, setOver] = useState(false);
  // Where a dragged dish would land: its index among this day's other dishes.
  const [mark, setMark] = useState<number | null>(null);
  // Phone: the add dialog, opened by "+" or (with the note field open) by the note's Edit.
  const [adding, setAdding] = useState<null | 'dish' | 'note'>(null);
  const row = layout === 'row';
  // Desktop, today: the dishes Cook opens, each in its own browser tab (design 6.12).
  const recipeCooks = useRecipeCooks(day.cooks, row && dayState(day.date, today) === 'today').cooks;
  const sheetLink = useSheetLink();
  const marksOn = useDayMarks();
  const dayLabel = useDayLabel()(day.date);
  const dragging = drag?.dragging ?? null;
  const check = dragging ? dropCheck(dragging, day, today) : null;
  const canMove = check?.ok === true;
  // A card dragged within its own day reorders it; that is never refused.
  const lifted = reorder?.lifted?.cook ?? null;
  const draggedCook = dragging?.kind === 'cook' ? dragging.cook : lifted;
  // A dish on a day, or one from the recipe box, lands at a place in the day's order.
  const placing = draggedCook != null || dragging?.kind === 'dish';
  const reordering = reorder?.active ?? false;
  const phoneCheck = lifted ? dropCheck({ kind: 'cook', cook: lifted }, day, today) : null;
  const phoneTarget = reorder?.target?.date === day.date ? reorder.target : null;
  const ownIndex = draggedCook ? day.cooks.findIndex((c) => c.id === draggedCook.id) : -1;
  const accepts = canMove || ownIndex >= 0;
  const others = draggedCook ? day.cooks.filter((c) => c.id !== draggedCook.id) : day.cooks;
  /** The drop index under the pointer, or null where dropping changes nothing. */
  const indexAt = (panel: Element, pointerX: number, pointerY: number): number | null => {
    const cards = [...panel.querySelectorAll('[data-cook-id]')].filter(
      (el) => el.getAttribute('data-cook-id') !== draggedCook?.id,
    );
    let index: number;
    if (row) {
      // Between the meal card's dishes it lands where the line shows; anywhere
      // else on the day, it goes last.
      const meal = panel.querySelector('[data-meal]')?.getBoundingClientRect();
      const inMeal =
        meal != null &&
        pointerX >= meal.left &&
        pointerX <= meal.right &&
        pointerY >= meal.top &&
        pointerY <= meal.bottom;
      index = inMeal ? dropIndex(cards, pointerY) : cards.length;
    } else {
      index = dropIndex(cards, pointerY);
    }
    return index === ownIndex ? null : index;
  };
  const dropProps = drag
    ? {
        'data-drop': check ? (canMove ? 'ok' : 'no') : undefined,
        'data-drop-over': canMove && over ? 'true' : undefined,
        onDragOver: (e: React.DragEvent) => {
          if (!accepts) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = dragging?.kind === 'dish' ? 'copy' : 'move';
          if (canMove && !over) setOver(true);
          if (placing) {
            const next = indexAt(e.currentTarget, e.clientX, e.clientY);
            if (next !== mark) setMark(next);
          }
        },
        onDragLeave: (e: React.DragEvent) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
            setOver(false);
            setMark(null);
          }
        },
        onDrop: (e: React.DragEvent) => {
          e.preventDefault();
          setOver(false);
          setMark(null);
          if (!accepts) return;
          if (!placing) return drag.drop(day.date);
          const index = indexAt(e.currentTarget, e.clientX, e.clientY);
          if (index === null) drag.end();
          // A dish from the recipe box is added last anyway: no place to ask for.
          else if (dragging?.kind === 'dish' && index >= others.length) drag.drop(day.date);
          else drag.drop(day.date, index);
        },
      }
    : reorder
      ? {
          'data-drop': phoneCheck ? (phoneCheck.ok ? 'ok' : 'no') : undefined,
          'data-drop-over': phoneCheck?.ok && phoneTarget ? 'true' : undefined,
        }
      : {};
  // The line showing where the dish lands: before the dish at that index, or
  // after the last one (or the note) for the end. Only while dragging.
  const shownMark = reorder ? (phoneTarget?.index ?? null) : placing && accepts ? mark : null;
  const markBefore = shownMark !== null ? others[shownMark]?.id : undefined;
  const markAfterLast =
    shownMark !== null && shownMark >= others.length ? others.at(-1)?.id : undefined;
  const markAfterNote = shownMark !== null && others.length === 0 && day.note != null;
  const markOf = (cook: CookCard) =>
    cook.id === markBefore ? 'before' : cook.id === markAfterLast ? 'after' : undefined;
  const state = dayState(day.date, today);
  const marks = marksOn(day.date);
  const panelProps = {
    tone: state,
    title: formatWeekday(day.date),
    subtitle: formatMonthDay(day.date),
    note: marks.length > 0 ? <DayMarks marks={marks} /> : undefined,
    badge: state === 'today' ? <Pill tone="accent">Today</Pill> : undefined,
    'aria-label': state === 'today' ? `Today, ${dayLabel}` : dayLabel,
    'data-date': day.date,
    'data-state': state,
    ...dropProps,
  };

  // Today's two actions, at the end of its last dish's row and before that
  // dish's menu, so the menus stay in one column (design 6.1): cook, then rate.
  const todayActions =
    state === 'today' ? (
      <div className="plan-today-actions plan-today-actions--end">
        {recipeCooks.length > 0 && (
          // A press, not a link: a browser opens tabs only from one.
          <Button icon="chef" size="sm" onClick={() => onCooked?.(openCookTabs(recipeCooks))}>
            Cook
          </Button>
        )}
        <ButtonLink
          variant="primary"
          icon="star"
          size="sm"
          to={paths.rateDay(day.date)}
          {...sheetLink}
        >
          Rate
        </ButtonLink>
      </div>
    ) : undefined;

  if (row) {
    return (
      <DayPanel
        {...panelProps}
        layout="row"
        picked={picked}
        action={
          <AddDishButton dayLabel={dayLabel} picks onOpen={() => onPick?.(day.date, 'dish')} />
        }
      >
        {day.note && (
          <PlanNote
            date={day.date}
            text={day.note}
            dayLabel={dayLabel}
            layout="line"
            drag={drag}
            markAfter={markAfterNote}
            onEdit={() => onPick?.(day.date, 'note')}
          />
        )}
        {day.cooks.length > 0 && (
          <MealCard data-meal quiet={state === 'past'}>
            {day.cooks.map((cook, i) => (
              <PlanRow
                key={cook.id}
                cook={cook}
                state={state}
                drag={drag}
                mark={markOf(cook)}
                action={i === day.cooks.length - 1 ? todayActions : undefined}
              />
            ))}
          </MealCard>
        )}
        {day.cooks.length === 0 && day.note == null && (
          // Clicking the empty day picks it, like its "+".
          <AddSlot icon={null} align="start" onClick={() => onPick?.(day.date, 'dish')}>
            Nothing planned
          </AddSlot>
        )}
      </DayPanel>
    );
  }

  return (
    <>
      <DayPanel
        {...panelProps}
        layout="block"
        action={
          reordering ? undefined : (
            <AddDishButton dayLabel={dayLabel} onOpen={() => setAdding('dish')} />
          )
        }
        footer={
          state === 'today' && day.cooks.length > 0 && !reordering ? (
            // Rate, for the day. A phone has no Cook: a dish is opened by tapping it (design 6.12).
            <ButtonLink
              variant="primary"
              icon="star"
              block
              to={paths.rateDay(day.date)}
              {...sheetLink}
            >
              Rate
            </ButtonLink>
          ) : undefined
        }
      >
        {day.note && (
          <PlanNote
            date={day.date}
            text={day.note}
            dayLabel={dayLabel}
            layout="row"
            reordering={reordering}
            markAfter={markAfterNote}
            onEdit={() => setAdding('note')}
          />
        )}
        {day.cooks.map((cook) => (
          <PlanCard key={cook.id} cook={cook} state={state} reorder={reorder} mark={markOf(cook)} />
        ))}
      </DayPanel>
      {/* Outside the panel, so an empty day's body stays empty and nothing shifts. */}
      {adding && (
        <AddDishDialog
          open
          date={day.date}
          dayLabel={dayLabel}
          dishesOnDay={day.cooks.map((c) => c.dish)}
          note={day.note}
          editNote={adding === 'note'}
          onClose={() => setAdding(null)}
        />
      )}
    </>
  );
}

/** The day note, first in the day; draggable on desktop like a dish. */
function PlanNote({
  date,
  text,
  dayLabel,
  layout,
  drag,
  reordering,
  markAfter,
  onEdit,
}: {
  date: string;
  text: string;
  dayLabel: string;
  /** `line` on the desktop worktop, `row` in the phone list. */
  layout: 'line' | 'row';
  drag?: PlanDrag;
  /** In Reorder mode the note has no menu. */
  reordering?: boolean;
  /** A dragged dish would land right after the note (the day has no other dishes). */
  markAfter?: boolean;
  onEdit: () => void;
}) {
  const line = (
    <DayNoteLine
      text={text}
      icon={noteIcon(text)}
      layout={layout}
      menu={
        reordering ? undefined : (
          <NoteMenu date={date} text={text} dayLabel={dayLabel} onEdit={onEdit} />
        )
      }
    />
  );
  if (markAfter && !drag) return <div data-drop-mark="after">{line}</div>;
  if (!drag) return line;
  const dragging = drag.dragging;
  return (
    <div
      className="plan-drag"
      draggable
      data-dragging={(dragging?.kind === 'note' && dragging.date === date) || undefined}
      data-drop-mark={markAfter ? 'after' : undefined}
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', text);
        e.dataTransfer.setDragImage(e.currentTarget, 24, 24);
        drag.start({ kind: 'note', date, text });
      }}
      onDragEnd={drag.end}
    >
      {line}
    </div>
  );
}

/** A dish in a desktop day's meal card: dragged by its row (design 6.1). */
function PlanRow({
  cook,
  state,
  drag,
  mark,
  action,
}: {
  cook: CookCard;
  state: 'past' | 'today' | 'future';
  drag?: PlanDrag;
  /** A dragged dish would land before or after this one. */
  mark?: 'before' | 'after';
  /** Today's Cook and Rate, on its last dish, before the menu. */
  action?: React.ReactNode;
}) {
  const { stats } = cook;
  const noFeedback = state === 'past' && !stats.hasActivity;
  // Under the name: the cook average only. The rating count and "made by" are
  // left to the dish page (design 6.1).
  let meta: React.ReactNode = null;
  if (noFeedback) {
    meta = 'No feedback';
  } else if (state !== 'future' && stats.ratingCount > 0) {
    meta = <Score average={stats.average} count={stats.ratingCount} showCount={false} />;
  } else if (state !== 'past' && cook.dish.needsDetails) {
    // Today and later: no recipe yet, and nobody has said it needs none (design 6.1).
    meta = 'Needs details';
  }
  return (
    <div
      className="plan-drag"
      draggable={drag != null}
      data-cook-id={cook.id}
      data-drop-mark={mark}
      data-dragging={
        (drag?.dragging?.kind === 'cook' && drag.dragging.cook.id === cook.id) || undefined
      }
      onDragStart={(e) => {
        if (!drag) return;
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', cook.dish.name);
        e.dataTransfer.setDragImage(e.currentTarget, 24, 24);
        drag.start({ kind: 'cook', cook });
      }}
      onDragEnd={drag?.end}
    >
      <DishRow
        dish={cook.dish}
        to={paths.dishCook(cook.dish.id, cook.id)}
        muted={noFeedback}
        meta={meta}
        action={action}
        end={<CookMenu cook={cook} tone="plain" />}
      />
    </div>
  );
}

/** A dish in the phone's day list: a card, lifted by press and hold (design 6.1). */
function PlanCard({
  cook,
  state,
  reorder,
  mark,
}: {
  cook: CookCard;
  state: 'past' | 'today' | 'future';
  reorder?: PhoneReorder;
  /** A dragged card would land before or after this one. */
  mark?: 'before' | 'after';
}) {
  const { stats } = cook;
  const noFeedback = state === 'past' && !stats.hasActivity;

  let meta: React.ReactNode = null;
  if (noFeedback) {
    meta = <Pill tone="muted">No feedback</Pill>;
  } else if (state === 'past') {
    meta = (
      <>
        <Score average={stats.average} count={stats.ratingCount} />
        {stats.madeBy.length > 0 && (
          <span>Made by {stats.madeBy.map((p) => p.name).join(', ')}</span>
        )}
      </>
    );
  } else if (state === 'today' && stats.ratingCount > 0) {
    meta = <Score average={stats.average} count={stats.ratingCount} />;
  } else if (cook.dish.needsDetails) {
    // Today and later: no recipe yet, and nobody has said it needs none (design 6.1).
    meta = <Pill tone="muted">Needs details</Pill>;
  }

  const reordering = reorder?.active ?? false;
  const card = (
    <DishCard
      dish={cook.dish}
      layout="row"
      to={paths.dishCook(cook.dish.id, cook.id)}
      muted={noFeedback}
      meta={reordering ? undefined : meta}
      menu={
        reorder?.active ? (
          <IconButton
            icon="grip"
            label={`Move ${cook.dish.name}`}
            className="plan-handle"
            {...reorder.handleProps(cook)}
          />
        ) : (
          <CookMenu cook={cook} tone="plain" />
        )
      }
    />
  );
  if (!reorder) return card;
  return (
    <div
      className="plan-hold"
      data-cook-id={cook.id}
      data-drop-mark={mark}
      data-reordering={reordering || undefined}
      data-pressing={reorder.pressing === cook.id || undefined}
      data-dragging={reorder.lifted?.cook.id === cook.id || undefined}
      {...(reordering ? {} : reorder.holdProps(cook))}
    >
      {card}
    </div>
  );
}
