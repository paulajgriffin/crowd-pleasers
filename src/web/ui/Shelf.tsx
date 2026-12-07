import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { IconButton } from './Button';
import { useIsWide } from './hooks';
import './Shelf.css';

/**
 * A titled row of cards that scrolls sideways (design 6.9, the Ideas shelves).
 *
 * On a phone the row runs to the screen edges and cards snap into place, with
 * the next one peeking in so it is clear the row scrolls. On desktop it shows
 * as many cards as fit, with previous and next buttons when there are more.
 * Every card on every shelf is the same width.
 */
export function Shelf({
  title,
  subtitle,
  children,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  /** One node per card; each becomes a list item. */
  children: ReactNode[];
}) {
  const id = useId();
  const wide = useIsWide();
  const row = useRef<HTMLUListElement>(null);
  const [ends, setEnds] = useState({ start: true, end: true });

  const measure = useCallback(() => {
    const el = row.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    setEnds({ start: el.scrollLeft <= 1, end: el.scrollLeft >= max - 1 });
  }, []);

  useEffect(() => {
    const el = row.current;
    if (!el) return;
    measure();
    const resize = new ResizeObserver(measure);
    resize.observe(el);
    el.addEventListener('scroll', measure, { passive: true });
    return () => {
      resize.disconnect();
      el.removeEventListener('scroll', measure);
    };
  }, [measure, children.length]);

  const page = (dir: 1 | -1) => {
    const el = row.current;
    if (el) el.scrollBy({ left: dir * el.clientWidth * 0.9, behavior: 'smooth' });
  };
  const scrolls = !(ends.start && ends.end);

  return (
    <section className="cp-shelf" aria-labelledby={`${id}-title`}>
      <div className="cp-shelf__head">
        <div className="cp-shelf__titles">
          <h2 className="cp-shelf__title" id={`${id}-title`}>
            {title}
          </h2>
          {subtitle && <p className="cp-shelf__subtitle">{subtitle}</p>}
        </div>
        {wide && scrolls && (
          <div className="cp-shelf__pager">
            <IconButton
              icon="chevron-left"
              label="Previous"
              disabled={ends.start}
              onClick={() => page(-1)}
            />
            <IconButton
              icon="chevron-right"
              label="Next"
              disabled={ends.end}
              onClick={() => page(1)}
            />
          </div>
        )}
      </div>
      <ul className="cp-shelf__row" ref={row} aria-labelledby={`${id}-title`}>
        {children.map((child, i) => (
          <li className="cp-shelf__item" key={i}>
            {child}
          </li>
        ))}
      </ul>
    </section>
  );
}
