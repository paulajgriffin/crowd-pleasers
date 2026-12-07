import type { HTMLAttributes, ReactNode } from 'react';
import './DayPanel.css';

/**
 * One day on the Plan screen: a heading (weekday, date, optional badge), the
 * day's cards, and a footer for the day's actions. Used as a block in the
 * phone day list and as a row of the desktop worktop.
 *
 * - `future`: a soft paper panel
 * - `today`: the same, outlined in the accent so it stands out in a row
 * - `past`: an open, outlined panel with a quieter heading (for reviewing)
 *
 * `layout="row"` (the desktop worktop, design 6.1) puts the day on the left
 * (weekday and badge, date, the note under it), its contents in the middle and
 * `action` at the right. It is as tall as its contents and has no surface of
 * its own: today is outlined in the accent, and a `picked` day (the one the
 * recipe box is adding to) in ink. It has no footer.
 */
export function DayPanel({
  title,
  subtitle,
  badge,
  note,
  action,
  tone = 'future',
  layout = 'block',
  picked,
  footer,
  children,
  className,
  ...rest
}: {
  /** "Wed" */
  title: ReactNode;
  /** "Nov 11" */
  subtitle?: ReactNode;
  /** e.g. a Pill: "Today" */
  badge?: ReactNode;
  /** A short line under the date, e.g. a holiday: "Thanksgiving". */
  note?: ReactNode;
  /** A control at the header's top right, after the badge (e.g. "+" to add a dish). */
  action?: ReactNode;
  tone?: 'future' | 'today' | 'past';
  /** `block` in the phone list, `row` on the desktop worktop. */
  layout?: 'block' | 'row';
  /** `row` only: this is the day being added to. */
  picked?: boolean;
  footer?: ReactNode;
  children?: ReactNode;
} & HTMLAttributes<HTMLElement>) {
  const noteLine = <div className="cp-day__note">{note}</div>;
  if (layout === 'row') {
    return (
      <section
        className={['cp-day', 'cp-day--row', `cp-day--${tone}`, className]
          .filter(Boolean)
          .join(' ')}
        data-picked={picked || undefined}
        {...rest}
      >
        <header className="cp-day__head">
          <div className="cp-day__titles">
            <div className="cp-day__titleline">
              <h2 className="cp-day__title">{title}</h2>
              {badge}
            </div>
            {subtitle && <div className="cp-day__subtitle">{subtitle}</div>}
            {note && noteLine}
          </div>
        </header>
        <div className="cp-day__body">{children}</div>
        <div className="cp-day__end">{action}</div>
      </section>
    );
  }
  return (
    <section
      className={['cp-day', `cp-day--${tone}`, className].filter(Boolean).join(' ')}
      {...rest}
    >
      <header className="cp-day__head">
        <div className="cp-day__titles">
          <h2 className="cp-day__title">{title}</h2>
          {subtitle && <div className="cp-day__subtitle">{subtitle}</div>}
          {note && noteLine}
        </div>
        <div className="cp-day__end">
          {badge}
          {action}
        </div>
      </header>
      <div className="cp-day__body">{children}</div>
      {footer && <div className="cp-day__footer">{footer}</div>}
    </section>
  );
}
