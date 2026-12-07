import type { ReactNode } from 'react';
import { Icon } from './icons';
import './ChoiceList.css';

export interface Choice {
  key: string;
  title: ReactNode;
  /** A second line, e.g. what is already planned that day. */
  detail?: ReactNode;
  /** A small mark on the right, e.g. a "Today" pill. */
  badge?: ReactNode;
  /** Shown but not tappable; `disabledReason` replaces the detail. */
  disabled?: boolean;
  disabledReason?: ReactNode;
  onChoose: () => void;
}

/** A list of full-width tappable rows: pick one of several options (e.g. a day). */
export function ChoiceList({
  choices,
  label,
  busyKey,
}: {
  choices: Choice[];
  /** Accessible name for the list. */
  label: string;
  /** The row whose choice is being saved; all rows wait meanwhile. */
  busyKey?: string | null;
}) {
  return (
    <ul className="cp-choices" aria-label={label}>
      {choices.map((c) => (
        <li key={c.key}>
          <button
            type="button"
            className="cp-choice"
            disabled={c.disabled || busyKey != null}
            aria-busy={busyKey === c.key || undefined}
            onClick={c.onChoose}
          >
            <span className="cp-choice__text">
              <span className="cp-choice__title">{c.title}</span>
              {(c.disabled ? c.disabledReason : c.detail) && (
                <span className="cp-choice__detail">
                  {c.disabled ? c.disabledReason : c.detail}
                </span>
              )}
            </span>
            {c.badge}
            {busyKey === c.key ? (
              <span className="cp-btn__spinner" aria-hidden="true" />
            ) : (
              !c.disabled && <Icon className="cp-choice__go" name="plus" size={18} />
            )}
          </button>
        </li>
      ))}
    </ul>
  );
}
