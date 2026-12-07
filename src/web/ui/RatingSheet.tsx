import { useId, type ReactNode } from 'react';
import type { DishRef } from '../../shared/types';
import { Icon } from './icons';
import { Initial } from './Layout';
import { PhotoTile } from './Photo';
import './RatingSheet.css';

/**
 * Pieces of the day rating sheet (design 6.2): a dish section head and a row
 * per household member. Saving is the caller's job.
 */

/** Thumbnail, dish name and actions (e.g. "Add photo") at the top of a dish section. */
export function DishSectionHead({
  dish,
  headingId,
  actions,
}: {
  dish: DishRef;
  /** Id for the heading, so the section can be labelled by it. */
  headingId?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="cp-dish-head">
      <div className="cp-dish-head__grid">
        <div className="cp-dish-head__thumb">
          <PhotoTile photo={dish.cover} name={dish.name} variant="thumb" />
        </div>
        <h2 id={headingId} className="cp-dish-head__name">
          {dish.name}
        </h2>
        {actions && <div className="cp-dish-head__actions">{actions}</div>}
      </div>
    </div>
  );
}

/** The list of people in one dish section. Holds `RaterRow`s. */
export function RaterList({ children }: { children: ReactNode }) {
  return <ul className="cp-raters">{children}</ul>;
}

/**
 * One person's row: name and stars, always. Tapping the name opens the
 * details (comment, "I made it"). On a narrow sheet the stars sit on their
 * own line so they can stay large.
 */
export function RaterRow({
  name,
  note,
  open,
  onToggle,
  stars,
  status,
  error,
  children,
}: {
  name: string;
  /** Shown after the name, quieter, e.g. "(you)". */
  note?: string;
  open: boolean;
  onToggle: () => void;
  /** A StarsInput. */
  stars: ReactNode;
  /** A SavedMark for this row. */
  status?: ReactNode;
  /** An ErrorState, shown whether or not the row is open. */
  error?: ReactNode;
  /** The details shown when open. */
  children?: ReactNode;
}) {
  const detailsId = useId();
  return (
    <li className="cp-rater" data-open={open}>
      <div className="cp-rater__line">
        <button
          type="button"
          className="cp-rater__who"
          aria-expanded={open}
          aria-controls={open ? detailsId : undefined}
          onClick={onToggle}
        >
          <Initial name={name} />
          <span className="cp-rater__name">
            {name}
            {note && <span className="cp-rater__note"> {note}</span>}
          </span>
          <Icon className="cp-rater__chevron" name="chevron-down" size={16} />
        </button>
        {status && <div className="cp-rater__status">{status}</div>}
        <div className="cp-rater__stars">{stars}</div>
      </div>
      {error && <div className="cp-rater__error">{error}</div>}
      {open && (
        <div id={detailsId} className="cp-rater__details">
          {children}
        </div>
      )}
    </li>
  );
}
