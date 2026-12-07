import type { ReactNode } from 'react';
import './Callout.css';

/**
 * A few lines set apart from what is around them. `accent` is something to
 * know before going on ("Amounts are doubled…"); `quiet` is an aside shown as
 * written, such as a dish's notes.
 */
export function Callout({
  tone = 'accent',
  label,
  children,
}: {
  tone?: 'accent' | 'quiet';
  /** Accessible name, e.g. "Notes". */
  label?: string;
  children: ReactNode;
}) {
  return (
    <p className={`cp-callout cp-callout--${tone}`} role="note" aria-label={label}>
      {children}
    </p>
  );
}
