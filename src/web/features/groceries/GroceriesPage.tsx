/**
 * Groceries (design 6.11): pick the days you are shopping for, choose how much
 * of each dish to make, and tick off what to buy, by shop section. The list is
 * built here from GET /api/groceries with the shared rules (shared/groceries.ts);
 * the days, multipliers and ticks are kept on the device (stored.ts).
 */
import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { addDays, formatMonthDay, formatWeekday } from '../../../shared/dates';
import {
  formatMultiplier,
  groceryList,
  GROCERY_DAYS,
  lineSources,
  MULTIPLIERS,
  SHOP_SECTIONS,
  type GroceryLine,
  type ShopSection,
} from '../../../shared/groceries';
import { siteKey } from '../../../shared/rules';
import type { GroceryDay, GroceryDish, IsoDate } from '../../../shared/types';
import { errorMessage, queryKeys, useApi } from '../../api';
import { paths } from '../../app/paths';
import { useSession } from '../../app/session';
import { useScreenDetail, useUsage } from '../../app/usage';
import {
  Button,
  ButtonLink,
  CheckLine,
  Disclosure,
  EmptyState,
  ErrorState,
  IconButton,
  ListGroup,
  Loading,
  PageHeader,
  Section,
  Stepper,
  TextField,
  ToggleChip,
  useIsWide,
} from '../../ui';
import { GHOST_CLASS, useLineDrag } from './drag';
import { newItemId, readChoices, writeChoices, type GroceryChoices } from './stored';
import './groceries.css';

/** "Mon 23" */
const chipLabel = (date: IsoDate) => `${formatWeekday(date)} ${Number(date.slice(8))}`;
/** "Mon, Nov 23" */
const dayLabel = (date: IsoDate) => `${formatWeekday(date)}, ${formatMonthDay(date)}`;

/** "Mon 23 – Sun 29" for days in a row, else "5 days from Mon 23". */
function daysSummary(dates: IsoDate[]): string {
  const first = dates[0];
  const last = dates[dates.length - 1];
  if (!first || !last) return 'no days';
  if (first === last) return chipLabel(first);
  const inRow = dates.every((d, i) => i === 0 || addDays(dates[i - 1]!, 1) === d);
  return inRow
    ? `${chipLabel(first)} – ${chipLabel(last)}`
    : `${dates.length} days from ${chipLabel(first)}`;
}

function plural(n: number, one: string, many: string) {
  return `${n} ${n === 1 ? one : many}`;
}

export function GroceriesPage() {
  const api = useApi();
  const { today } = useSession();
  const view = useQuery({ queryKey: queryKeys.groceries, queryFn: () => api.groceries.get() });
  const [choices, setChoices] = useState<GroceryChoices>(() => readChoices(today));
  useEffect(() => writeChoices(choices), [choices]);

  return (
    <div className="groceries">
      <PageHeader title="Groceries" />
      {view.isPending ? (
        <Loading />
      ) : view.isError ? (
        <ErrorState message={errorMessage(view.error)} onRetry={() => view.refetch()} />
      ) : (
        <Groceries days={view.data.days} choices={choices} setChoices={setChoices} />
      )}
    </div>
  );
}

function Groceries({
  days,
  choices,
  setChoices,
}: {
  days: GroceryDay[];
  choices: GroceryChoices;
  setChoices: (update: (c: GroceryChoices) => GroceryChoices) => void;
}) {
  const wide = useIsWide();
  const [planOpen, setPlanOpen] = useState(false);
  const chosen = new Set(choices.days);
  const chosenDays = days.filter((d) => chosen.has(d.date));
  const dishes = chosenDays.flatMap((d) => d.dishes);
  const multiplier = (cookId: string) => choices.multipliers[cookId] ?? 1;

  const sections = groceryList(
    dishes.map((d) => ({
      cookId: d.cookId,
      dishId: d.dish.id,
      dishName: d.dish.name,
      multiplier: multiplier(d.cookId),
      ingredients: d.ingredients,
    })),
    choices.added,
    choices.sections,
  );
  const ticks = new Set(choices.ticks);
  const lines = sections.flatMap((s) => s.lines);
  // A covered line (negative items leave nothing to buy) counts as done.
  const done = (l: GroceryLine) => l.covered || ticks.has(l.tickKey);
  const toBuy = lines.filter((l) => !done(l)).length;
  const tickedLines = lines.filter((l) => !l.covered && ticks.has(l.tickKey));
  const anyTicked = tickedLines.length > 0;

  // The usage log (design section 5): the list's size as it opened, and that
  // each control was used. Never a food, a tick's line or what was typed.
  const { track } = useUsage();
  useScreenDetail('/groceries', { lines: lines.length, ticked: tickedLines.length });

  const toggleDay = (date: IsoDate, on: boolean) => {
    track('groceries_days_changed', {}, {});
    setChoices((c) => ({
      ...c,
      days: on ? [...c.days, date].sort() : c.days.filter((d) => d !== date),
    }));
  };
  const nextMultiplier = (from: number, by: 1 | -1) => {
    const at = MULTIPLIERS.indexOf(from as (typeof MULTIPLIERS)[number]);
    return MULTIPLIERS[Math.min(MULTIPLIERS.length - 1, Math.max(0, at + by))] ?? 1;
  };
  const step = (cookId: string, by: 1 | -1) => {
    const next = nextMultiplier(multiplier(cookId), by);
    if (next !== multiplier(cookId)) {
      const dishId = dishes.find((d) => d.cookId === cookId)?.dish.id;
      track('groceries_multiplier_changed', { cookId, dishId }, { multiplier: next });
    }
    setChoices((c) => ({
      ...c,
      multipliers: {
        ...c.multipliers,
        [cookId]: nextMultiplier(c.multipliers[cookId] ?? 1, by),
      },
    }));
  };
  const tick = (line: GroceryLine, on: boolean) => {
    const others = tickedLines.filter((l) => l.tickKey !== line.tickKey).length;
    track('groceries_line_ticked', {}, { on, lines: lines.length, ticked: others + (on ? 1 : 0) });
    setChoices((c) => ({
      ...c,
      ticks: on
        ? [...c.ticks.filter((t) => t !== line.tickKey), line.tickKey]
        : c.ticks.filter((t) => t !== line.tickKey),
    }));
  };
  // Ticked items added by hand are bought, so they go too (design 6.11).
  const clearTicks = () => {
    track('groceries_ticks_cleared', {}, {});
    setChoices((c) => {
      const shown = new Set(lines.map((l) => l.tickKey));
      const bought = new Set(lines.filter((l) => ticks.has(l.tickKey)).flatMap((l) => l.added));
      return {
        ...c,
        ticks: c.ticks.filter((t) => !shown.has(t)),
        added: c.added.filter((a) => !bought.has(a.id)),
      };
    });
  };
  // Dragged back to the section the word list chose, the food's own choice is forgotten.
  const moveLine = (line: GroceryLine, section: ShopSection) => {
    track('groceries_line_moved', {}, {});
    setChoices((c) => {
      const sections = { ...c.sections };
      if (section === line.listedSection) delete sections[line.key];
      else sections[line.key] = section;
      return { ...c, sections };
    });
  };
  const drag = useLineDrag(moveLine);
  // While a line is dragged every section is a place to drop it, empty ones too.
  const shown = drag.dragging
    ? SHOP_SECTIONS.map((s) => sections.find((f) => f.key === s.key) ?? { ...s, lines: [] })
    : sections;
  const addItem = (text: string) => {
    track('groceries_item_added', {}, {});
    setChoices((c) => ({ ...c, added: [...c.added, { id: newItemId(), text }] }));
  };
  const removeAdded = (line: GroceryLine) =>
    setChoices((c) => ({ ...c, added: c.added.filter((a) => !line.added.includes(a.id)) }));

  const withList = dishes.filter((d) => d.ingredients.length > 0);
  const fromRecipes = lines.some((l) => l.dishes.length > 0);
  const skipped = withList.filter((d) => multiplier(d.cookId) === 0).length;
  const scaled = withList.filter((d) => ![0, 1].includes(multiplier(d.cookId))).length;
  const withoutList = dishes.length - withList.length;
  const summary = [
    plural(dishes.length, 'dish', 'dishes'),
    scaled > 0 && `${scaled} scaled`,
    skipped > 0 && `${skipped} skipped`,
    withoutList > 0 && `${withoutList} without a list`,
  ]
    .filter(Boolean)
    .join(' · ');

  const dayChips = (
    <div className="groceries__days" role="group" aria-label="Days">
      {days.slice(0, GROCERY_DAYS).map((d, i) => (
        <ToggleChip
          key={d.date}
          pressed={chosen.has(d.date)}
          onChange={(on) => toggleDay(d.date, on)}
        >
          {chipLabel(d.date)}
          {i === 0 && <span className="cp-muted"> · Today</span>}
        </ToggleChip>
      ))}
    </div>
  );
  const dishList = chosenDays.length > 0 && (
    <DishList days={chosenDays} multiplier={multiplier} onStep={step} />
  );

  return (
    <div className="groceries__layout">
      {wide ? (
        <div className="groceries__plan">
          <Section title="Shopping for">{dayChips}</Section>
          {dishList && <Section title="Dishes">{dishList}</Section>}
        </div>
      ) : (
        // On a phone the choices fold under one line, so the list is at the top in the shop.
        <Disclosure
          summary={
            <span className="groceries__summary">
              <span>Shopping for {daysSummary(choices.days)}</span>
              {chosenDays.length > 0 && <span className="cp-muted">{summary}</span>}
            </span>
          }
          open={planOpen}
          onToggle={setPlanOpen}
        >
          <div className="groceries__plan">
            {dayChips}
            {dishList}
          </div>
        </Disclosure>
      )}

      <div className="groceries__list">
        <Section
          title={
            lines.length === 0
              ? 'To buy'
              : toBuy > 0
                ? `${toBuy} to buy`
                : anyTicked
                  ? 'All ticked off'
                  : 'Nothing to buy'
          }
        >
          <AddItem onAdd={addItem} />
          {chosenDays.length === 0 ? (
            <EmptyState icon="basket" title="Choose the days you are shopping for" />
          ) : dishes.length === 0 ? (
            <EmptyState
              icon="basket"
              title="Nothing planned on these days"
              action={
                <ButtonLink to={paths.plan()} variant="quiet">
                  Go to the Plan
                </ButtonLink>
              }
            />
          ) : withList.length === 0 ? (
            <EmptyState icon="basket" title="None of these dishes has an ingredient list" />
          ) : !fromRecipes ? (
            <EmptyState icon="basket" title="Nothing to buy" body="Every dish is skipped." />
          ) : null}
          {lines.length > 0 && (
            <div className="groceries__sections">
              {shown.map((s) => (
                <ListGroup
                  key={s.key}
                  title={s.title}
                  dropKey={s.key}
                  drop={drag.dragging ? (drag.over === s.key ? 'over' : 'target') : undefined}
                >
                  {[...s.lines]
                    .sort((a, b) => Number(done(a)) - Number(done(b)))
                    .map((l) => (
                      <li
                        key={l.key}
                        className="groceries__line"
                        data-dragging={drag.dragging?.line.key === l.key || undefined}
                        {...drag.lineProps(l)}
                      >
                        <CheckLine
                          checked={done(l)}
                          disabled={l.covered}
                          onChange={(on) => tick(l, on)}
                          title={l.text}
                          detail={lineSources(l)}
                        />
                        {l.added.length > 0 && (
                          <IconButton
                            icon="close"
                            size="sm"
                            label={`Remove ${l.text}`}
                            onClick={() => removeAdded(l)}
                            data-no-drag
                          />
                        )}
                      </li>
                    ))}
                </ListGroup>
              ))}
            </div>
          )}
          {anyTicked && (
            <div className="groceries__clear">
              <Button variant="quiet" onClick={clearTicks}>
                Clear ticks
              </Button>
            </div>
          )}
        </Section>
      </div>
      {drag.dragging && (
        <div className={GHOST_CLASS} style={{ width: drag.dragging.width }} aria-hidden="true">
          <CheckLine
            checked={false}
            onChange={() => {}}
            title={drag.dragging.line.text}
            detail={lineSources(drag.dragging.line)}
          />
        </div>
      )}
    </div>
  );
}

/** The "Add an item" field (design 6.11): Add or Enter puts it on the list and clears the field. */
function AddItem({ onAdd }: { onAdd: (text: string) => void }) {
  const [text, setText] = useState('');
  return (
    <form
      className="groceries__add"
      onSubmit={(e) => {
        e.preventDefault();
        if (!text.trim()) return;
        onAdd(text.trim());
        setText('');
      }}
    >
      <TextField
        label="Add an item"
        hideLabel
        placeholder="Add an item: milk, -1 onion…"
        value={text}
        onChange={(e) => setText(e.target.value)}
        enterKeyHint="done"
        autoComplete="off"
      />
      <Button type="submit" disabled={!text.trim()}>
        Add
      </Button>
    </form>
  );
}

function DishList({
  days,
  multiplier,
  onStep,
}: {
  days: GroceryDay[];
  multiplier: (cookId: string) => number;
  onStep: (cookId: string, by: 1 | -1) => void;
}) {
  return (
    <div className="groceries__dishes">
      {days.map((day) => (
        <ListGroup
          key={day.date}
          title={dayLabel(day.date)}
          aside={day.note ?? undefined}
          label={`Dishes on ${dayLabel(day.date)}`}
        >
          {day.dishes.length === 0 ? (
            <li className="groceries__dish cp-muted">
              {day.note ? 'No dishes' : 'Nothing planned'}
            </li>
          ) : (
            day.dishes.map((d) => (
              <li key={d.cookId} className="groceries__dish">
                <DishLine
                  dish={d}
                  multiplier={multiplier(d.cookId)}
                  onStep={(by) => onStep(d.cookId, by)}
                />
              </li>
            ))
          )}
        </ListGroup>
      ))}
    </div>
  );
}

function DishLine({
  dish,
  multiplier,
  onStep,
}: {
  dish: GroceryDish;
  multiplier: number;
  onStep: (by: 1 | -1) => void;
}) {
  const hasList = dish.ingredients.length > 0;
  const at = MULTIPLIERS.indexOf(multiplier as (typeof MULTIPLIERS)[number]);
  const where = dish.cookbookTitle
    ? `${dish.cookbookTitle}${dish.cookbookPage ? `, p. ${dish.cookbookPage}` : ''}`
    : null;
  const site = siteKey(dish.linkUrl);
  return (
    <>
      <span className={`groceries__dish-text${hasList && multiplier === 0 ? ' cp-muted' : ''}`}>
        <Link to={paths.dish(dish.dish.id)}>{dish.dish.name}</Link>
        {hasList ? (
          dish.recipeYield && <span className="cp-muted">{dish.recipeYield}</span>
        ) : (
          <span className="cp-muted">
            No ingredient list
            {where ? (
              ` · ${where}`
            ) : site && dish.linkUrl ? (
              <>
                {' · '}
                <a href={dish.linkUrl} target="_blank" rel="noreferrer">
                  Recipe on {site}
                </a>
              </>
            ) : null}
          </span>
        )}
      </span>
      {hasList && (
        <Stepper
          label={`${dish.dish.name} amount`}
          value={formatMultiplier(multiplier)}
          muted={multiplier === 0}
          canDecrement={at > 0}
          canIncrement={at < MULTIPLIERS.length - 1}
          onDecrement={() => onStep(-1)}
          onIncrement={() => onStep(1)}
        />
      )}
    </>
  );
}
