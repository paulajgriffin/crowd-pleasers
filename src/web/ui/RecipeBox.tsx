import { useId, useSyncExternalStore, type HTMLAttributes, type ReactNode, type Ref } from 'react';
import type { DishRef } from '../../shared/types';
import { Button } from './Button';
import { DishCard } from './DishCard';
import { Icon } from './icons';
import { DishRow } from './MealCard';
import './RecipeBox.css';

/** The recipe box draws its dishes as cards in a window at least this wide (design 6.1). */
const CARDS_QUERY = '(min-width: 1200px)';

function subscribeCards(onChange: () => void) {
  const mql = window.matchMedia(CARDS_QUERY);
  mql.addEventListener('change', onChange);
  return () => mql.removeEventListener('change', onChange);
}

/**
 * Which form the recipe box takes in this window: dish cards from about
 * 1200px wide, a list of dish rows in a narrower one.
 */
export function useRecipeBoxForm(): 'cards' | 'list' {
  return useSyncExternalStore(
    subscribeCards,
    () => (window.matchMedia(CARDS_QUERY).matches ? 'cards' : 'list'),
    () => 'cards',
  );
}

/**
 * The recipe box (design 6.1): the panel beside the desktop Plan's days that
 * holds the dishes that could go on one. It fills the height its parent gives
 * it; its head stays put and its dishes scroll inside it.
 *
 * It has two headings. Browsing: "Recipe box" over `title`. With `adding`
 * (a day is picked): "Adding to" over the day, with a Done button, and the
 * panel is outlined like the picked day. Under the heading come `hint`, the
 * search field and `extra` (what the picked day already has).
 *
 * Its children are RecipeBoxDish items, in the `form` they were given.
 *
 * `first` is a list ahead of the box's own, with a heading and note of its
 * own: the suggested dishes (design 6.1). Its dishes are always rows
 * (RecipeBoxDish in its `list` form), one to a line, whatever form the box's
 * own dishes take, and `more` is a quiet control under them that shows the
 * rest ("6 more suggested"). Without `first` the box draws as it always has.
 */
export function RecipeBox({
  title,
  adding,
  hint,
  search,
  searchRef,
  extra,
  first,
  heading,
  note,
  form,
  children,
  after,
  ...rest
}: {
  /** The heading while browsing: "What could go on the plan". */
  title: string;
  /** A day is picked: its name ("Saturday, Nov 28") and how to end it. */
  adding?: { day: string; onDone: () => void };
  hint?: ReactNode;
  search: {
    value: string;
    onChange: (value: string) => void;
    /** Accessible name for the field; not shown. */
    label: string;
    placeholder?: string;
    busy?: boolean;
    onEnter?: () => void;
  };
  /** The search field's input, e.g. to move focus to it when a day is picked. */
  searchRef?: Ref<HTMLInputElement>;
  extra?: ReactNode;
  /** A list of rows ahead of the box's own dishes. */
  first?: {
    /** "Suggested". */
    heading: ReactNode;
    /** Beside it, quieter: "For the week ahead". */
    note?: ReactNode;
    /** RecipeBoxDish items in their `list` form. */
    children: ReactNode;
    /** Under the rows, when some are held back: what it says, and what it does. */
    more?: { label: string; onClick: () => void };
  };
  /** Over the dishes: "All dishes". Left out, the box's own list has no heading. */
  heading?: ReactNode;
  /** Beside the heading, quieter: "Newest first". */
  note?: ReactNode;
  form: 'cards' | 'list';
  /** RecipeBoxDish items. */
  children?: ReactNode;
  /** Under the dishes: an empty message, or a row that adds a new dish. */
  after?: ReactNode;
} & Omit<HTMLAttributes<HTMLElement>, 'title'>) {
  const id = useId();
  return (
    <aside
      className="cp-recipe-box"
      data-adding={adding ? 'true' : undefined}
      aria-labelledby={`${id}-eyebrow ${id}-title`}
      {...rest}
    >
      <div className="cp-recipe-box__head">
        <div className="cp-recipe-box__eyebrow" id={`${id}-eyebrow`}>
          {adding ? 'Adding to' : 'Recipe box'}
        </div>
        <div className="cp-recipe-box__titlebar">
          <h2 className="cp-recipe-box__title" id={`${id}-title`}>
            {adding ? adding.day : title}
          </h2>
          {adding && (
            <Button variant="ink" size="sm" onClick={adding.onDone}>
              Done
            </Button>
          )}
        </div>
        {hint && <p className="cp-recipe-box__hint">{hint}</p>}
        <div className="cp-search__input-wrap">
          <Icon className="cp-search__icon" name="search" size={18} />
          <input
            ref={searchRef}
            className="cp-input cp-search__input"
            type="search"
            aria-label={search.label}
            aria-busy={search.busy || undefined}
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint={search.onEnter ? 'go' : 'search'}
            placeholder={search.placeholder}
            value={search.value}
            onChange={(e) => search.onChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && search.onEnter) {
                e.preventDefault();
                search.onEnter();
              }
            }}
          />
        </div>
        {extra}
      </div>
      <div className="cp-recipe-box__body">
        {first && (
          <div className="cp-recipe-box__first">
            <div className="cp-recipe-box__listhead">
              <h3 className="cp-recipe-box__heading" id={`${id}-first`}>
                {first.heading}
              </h3>
              {first.note && <span className="cp-recipe-box__note">{first.note}</span>}
            </div>
            <ul
              className="cp-recipe-box__list cp-recipe-box__list--list"
              aria-labelledby={`${id}-first`}
            >
              {first.children}
            </ul>
            {first.more && (
              <div className="cp-recipe-box__more">
                <Button variant="quiet" onClick={first.more.onClick}>
                  {first.more.label}
                  <Icon name="chevron-right" size={20} />
                </Button>
              </div>
            )}
          </div>
        )}
        {heading != null && (
          <div className="cp-recipe-box__listhead">
            <h3 className="cp-recipe-box__heading" id={`${id}-list`}>
              {heading}
            </h3>
            {note && <span className="cp-recipe-box__note">{note}</span>}
          </div>
        )}
        <ul
          className={`cp-recipe-box__list cp-recipe-box__list--${form}`}
          aria-labelledby={heading != null ? `${id}-list` : undefined}
        >
          {children}
        </ul>
        {after}
      </div>
    </aside>
  );
}

/**
 * One dish in the recipe box: the kit dish card (`cards`) or a dish row
 * (`list`), with the same link, meta line and `action` (Add, while a day is
 * picked) either way. `dimmed` is a dish already on an upcoming day; its
 * action stays at full strength, since it can still go on another day.
 * `oneLine` keeps a row's meta line to one line, cut short where it does not
 * fit (DishRow's `oneLine`); a card's line is never cut.
 * Other props (drag handlers, data attributes) go on the list item.
 */
export function RecipeBoxDish({
  form,
  dish,
  to,
  meta,
  action,
  dimmed,
  oneLine,
  ...rest
}: {
  form: 'cards' | 'list';
  dish: DishRef;
  to: string;
  meta?: ReactNode;
  action?: ReactNode;
  dimmed?: boolean;
  oneLine?: boolean;
} & HTMLAttributes<HTMLLIElement>) {
  return (
    <li className="cp-recipe-box__item" data-dimmed={dimmed || undefined} {...rest}>
      {form === 'cards' ? (
        <DishCard dish={dish} to={to} layout="stack" meta={meta} footer={action} />
      ) : (
        <DishRow surface dish={dish} to={to} meta={meta} end={action} oneLine={oneLine} />
      )}
    </li>
  );
}
