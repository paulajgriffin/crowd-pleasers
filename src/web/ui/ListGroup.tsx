import type { ReactNode } from 'react';
import './ListGroup.css';

/**
 * A small heading over a list, e.g. a shop section or a day on the grocery
 * list (design 6.11). Children are the list's `<li>`s.
 *
 * While something is dragged over a page of groups, each can show itself as a
 * place to drop it: `drop="target"`, outlined when `drop="over"`. A group with
 * nothing in it then shows a "Drop here" area. `dropKey` names the group for
 * finding it under the pointer (`[data-drop-key]`).
 */
export function ListGroup({
  title,
  aside,
  label,
  drop,
  dropKey,
  children,
}: {
  title: ReactNode;
  /** A note beside the heading, e.g. the day's note. */
  aside?: ReactNode;
  /** Accessible name for the list, when the title is not plain text. */
  label?: string;
  drop?: 'target' | 'over';
  dropKey?: string;
  children?: ReactNode;
}) {
  const empty = !children || (Array.isArray(children) && children.length === 0);
  return (
    <section
      className={`cp-list-group${drop ? ` cp-list-group--drop cp-list-group--${drop}` : ''}`}
      data-drop-key={dropKey}
    >
      <div className="cp-list-group__head">
        <h3 className="cp-list-group__title">{title}</h3>
        {aside && <span className="cp-list-group__aside">{aside}</span>}
      </div>
      <ul
        className="cp-list-group__items"
        aria-label={label ?? (typeof title === 'string' ? title : undefined)}
      >
        {children}
        {drop && empty && (
          <li className="cp-list-group__drop-here" aria-hidden="true">
            Drop here
          </li>
        )}
      </ul>
    </section>
  );
}
