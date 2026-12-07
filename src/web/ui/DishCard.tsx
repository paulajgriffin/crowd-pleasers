import type { ReactNode } from 'react';
import { Link } from 'react-router';
import type { DishRef } from '../../shared/types';
import { PhotoTile } from './Photo';
import { SiteIcon } from './SiteIcon';

/**
 * A dish as a card: photo (or placeholder) plus name and a meta line.
 *
 * - `row`: thumbnail on the left (lists, phone Plan, search results)
 * - `stack`: photo on top, name in full
 *
 * (A dish on a day of the desktop Plan is a DishRow in a MealCard.)
 *
 * The whole card is one link (`to`), a link to another site (`href`, opened in
 * a new tab; `onClick` is also called), or a button (`onClick`); `menu` sits above it
 * and stays separately clickable, and so does `footer` (actions under the meta
 * line, at the bottom of the card). `muted` is the greyed "No feedback" state.
 * A dish linked to a website shows the site's icon as a badge on the photo's
 * corner (design section 8, "Site badge").
 */
export function DishCard({
  dish,
  to,
  href,
  onClick,
  layout = 'row',
  meta,
  muted,
  menu,
  footer,
  label,
}: {
  dish: DishRef;
  to?: string;
  /** Another site's page, opened in a new tab. */
  href?: string;
  onClick?: () => void;
  layout?: 'row' | 'stack';
  meta?: ReactNode;
  muted?: boolean;
  menu?: ReactNode;
  footer?: ReactNode;
  /** Accessible name for the link; defaults to the dish name. */
  label?: string;
}) {
  const name = href ? (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="cp-dish-card__link"
      aria-label={label}
      onClick={onClick}
    >
      {dish.name}
    </a>
  ) : to ? (
    <Link to={to} className="cp-dish-card__link" aria-label={label}>
      {dish.name}
    </Link>
  ) : onClick ? (
    <button type="button" className="cp-dish-card__link" aria-label={label} onClick={onClick}>
      {dish.name}
    </button>
  ) : (
    dish.name
  );

  return (
    <article
      className={['cp-dish-card', `cp-dish-card--${layout}`, muted && 'cp-dish-card--muted']
        .filter(Boolean)
        .join(' ')}
    >
      <div className="cp-dish-card__media">
        <PhotoTile
          photo={dish.cover}
          name={dish.name}
          variant={layout === 'row' ? 'thumb' : 'card'}
        />
        {dish.siteIcon && (
          <span className="cp-dish-card__site">
            <SiteIcon src={dish.siteIcon} variant="badge" size={layout === 'row' ? 20 : 24} />
          </span>
        )}
      </div>
      <div className="cp-dish-card__body">
        <h3 className="cp-dish-card__name">{name}</h3>
        {meta && <div className="cp-dish-card__meta">{meta}</div>}
        {footer && <div className="cp-dish-card__footer">{footer}</div>}
      </div>
      {menu && <div className="cp-dish-card__menu">{menu}</div>}
    </article>
  );
}
