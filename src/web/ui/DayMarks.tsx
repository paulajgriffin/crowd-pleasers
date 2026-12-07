import { Fragment } from 'react';
import type { DayMark } from '../../shared/holidays';

/**
 * What a day is named for, as one line: "Memorial Day · 🍔 Hamburger Day".
 * The emoji is decoration, hidden from screen readers. Renders nothing when
 * there are no marks.
 */
export function DayMarks({ marks }: { marks: DayMark[] }) {
  if (marks.length === 0) return null;
  return (
    <>
      {marks.map((m, i) => (
        <Fragment key={m.name}>
          {i > 0 && ' · '}
          {m.emoji && <span aria-hidden="true">{m.emoji} </span>}
          {m.name}
        </Fragment>
      ))}
    </>
  );
}
