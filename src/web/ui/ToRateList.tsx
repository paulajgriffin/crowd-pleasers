import type { ReactNode } from 'react';
import type { LinkProps } from 'react-router';
import { Button, ButtonLink } from './Button';
import { Icon } from './icons';
import './ToRateList.css';

/**
 * A short list of things waiting to be done, above a page's main content: the
 * dinners still to rate, on the Plan (design 6.1, "Still to rate"). A small
 * heading over ruled rows, each a ToRateRow. `more` is a quiet control under
 * the rows when some are held back ("2 more").
 */
export function ToRateList({
  title,
  more,
  children,
}: {
  title: string;
  /** Under the rows, when some are held back: what it says, and what it does. */
  more?: { label: string; onClick: () => void };
  /** ToRateRow items. */
  children: ReactNode;
}) {
  return (
    <section className="cp-to-rate" aria-label={title}>
      <h2 className="cp-to-rate__title">{title}</h2>
      <ul className="cp-to-rate__rows">{children}</ul>
      {more && (
        <div className="cp-to-rate__more">
          <Button variant="quiet" size="sm" onClick={more.onClick}>
            {more.label}
            <Icon name="chevron-right" size={16} />
          </Button>
        </div>
      )}
    </section>
  );
}

/**
 * One row of a ToRateList: when ("Yesterday"), what ("Lasagna, Green salad"),
 * and one plain button that does it. The whole row is the button's target, so
 * it is one link with the row's words as its name. `link` holds anything else
 * the link needs (router state, an onClick).
 */
export function ToRateRow({
  when,
  what,
  to,
  action = 'Rate',
  link,
}: {
  when: string;
  what: string;
  to: LinkProps['to'];
  action?: string;
  link?: Omit<LinkProps, 'to' | 'className' | 'children'>;
}) {
  return (
    <li className="cp-to-rate__row">
      <span className="cp-to-rate__text">
        <span className="cp-to-rate__when">{when}</span>
        <span className="cp-to-rate__what">{what}</span>
      </span>
      <ButtonLink
        to={to}
        size="sm"
        icon="star"
        className="cp-to-rate__action"
        aria-label={`${action} ${when}: ${what}`}
        {...link}
      >
        {action}
      </ButtonLink>
    </li>
  );
}
