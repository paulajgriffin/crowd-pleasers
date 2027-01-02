import { Fragment, type HTMLAttributes, type ReactNode } from 'react';
import { Link } from 'react-router';
import type { DishRef } from '../../shared/types';
import { PhotoTile } from './Photo';
import { SiteIcon } from './SiteIcon';
import './MealCard.css';

/**
 * A day's dishes on the desktop Plan (design 6.1, "The days"): one card of
 * DishRows, one under another in the day's order, each the card's full width.
 * Every dish is the same row; none is drawn larger. The card is as tall as
 * its rows, so nothing scrolls in it.
 *
 * Every row's menu is in one column at the card's right edge, so the menus
 * line up down the page (design 6.1, "The menus line up"). A control for the
 * whole day (today's Cook and Rate) goes in the last row's `action`, before
 * its menu, not after it. `quiet` is a past day: the same rows, quieter.
 *
 * While a dish is dragged, `data-drop-mark="before"` or `"after"` on a child
 * draws the line where it will land, above or below that row.
 */
export function MealCard({
  children,
  quiet,
  className,
  ...rest
}: {
  /** One node per dish: a DishRow, or a wrapper around one. */
  children: ReactNode;
  quiet?: boolean;
} & HTMLAttributes<HTMLDivElement>) {
  return (
    // The box measures the card's width, for a layout that depends on it (MealCard.css).
    <div className="cp-meal-box">
      <div
        className={['cp-meal', quiet && 'cp-meal--quiet', className].filter(Boolean).join(' ')}
        {...rest}
      >
        {children}
      </div>
    </div>
  );
}

/**
 * A word or two picked out in a dish row's or a dish card's line: heavier and
 * in ink, like a score. For the food a suggested dish shares with the plan
 * ("Uses **fresh basil**, like tonight's dinner"). The line is a row of
 * pieces, so put the whole sentence in one `<span>`, with this inside it.
 */
export function Picked({ children }: { children: ReactNode }) {
  return <b className="cp-picked">{children}</b>;
}

/**
 * The ingredients a search found a dish by (design section 5, Search by
 * ingredient), as one piece of a dish's line: each as the recipe writes it up
 * to its food, the food picked out, with commas between ("1 pound **chicken
 * thighs**, 5 ounces **spinach**"). Works in a DishRow's or a DishCard's meta
 * and in a ResultLine's.
 */
export function FoundIngredients({
  items,
}: {
  items: readonly { before: string; food: string }[];
}) {
  return (
    <span>
      {items.map((item, i) => (
        <Fragment key={i}>
          {i > 0 && ', '}
          {item.before}
          <Picked>{item.food}</Picked>
        </Fragment>
      ))}
    </span>
  );
}

/**
 * A dish as a compact row: a small photo (56×42) or its placeholder tile, with
 * the site badge on its corner; the name in full, wrapping as it needs; a meta
 * line under the name; and `end`, a control that is always shown (the dish's
 * menu on a day, Add in the recipe box's list). `action` goes between the name
 * and `end`: today's Cook and Rate on the day's last row, so that `end` stays
 * in line with the other rows' menus.
 *
 * The photo and the name are one link (`to`); `end` stays separately
 * clickable. `muted` is the greyed "No feedback" state. `surface` draws the
 * row as a small card of its own (the recipe box's list); without it the row
 * sits on its MealCard.
 *
 * `oneLine` keeps the meta line to one line, cut short with an ellipsis where
 * it does not fit (a sentence beside a button in a narrow box). Only what is
 * drawn is cut: the whole line stays in the page, so a screen reader reads it
 * all. Its last piece is the one cut, so put a sentence last, in one `<span>`.
 */
export function DishRow({
  dish,
  to,
  meta,
  action,
  end,
  muted,
  surface,
  oneLine,
  label,
}: {
  dish: DishRef;
  to?: string;
  meta?: ReactNode;
  /** A control for the whole day, before `end` (today's Cook and Rate). */
  action?: ReactNode;
  end?: ReactNode;
  muted?: boolean;
  surface?: boolean;
  oneLine?: boolean;
  /** Accessible name for the link; defaults to the dish name. */
  label?: string;
}) {
  return (
    <article
      className={[
        'cp-dish-row',
        surface && 'cp-dish-row--surface',
        muted && 'cp-dish-row--muted',
        oneLine && 'cp-dish-row--one-line',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <div className="cp-dish-row__media">
        <PhotoTile photo={dish.cover} name={dish.name} variant="thumb" ratio="4 / 3" />
        {dish.siteIcon && (
          <span className="cp-dish-row__site">
            <SiteIcon src={dish.siteIcon} variant="badge" size={18} />
          </span>
        )}
      </div>
      <div className="cp-dish-row__body">
        <h3 className="cp-dish-row__name">
          {to ? (
            <Link to={to} className="cp-dish-row__link" aria-label={label}>
              {dish.name}
            </Link>
          ) : (
            dish.name
          )}
        </h3>
        {meta && <div className="cp-dish-row__meta">{meta}</div>}
      </div>
      {action && <div className="cp-dish-row__action">{action}</div>}
      {end && <div className="cp-dish-row__end">{end}</div>}
    </article>
  );
}
