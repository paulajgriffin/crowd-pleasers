import type { ReactNode } from 'react';
import { Icon } from './icons';
import './CheckLine.css';

/**
 * A full-width line to tick off, e.g. on the grocery list (design 6.11): a
 * tick box, a title and a smaller detail under it. Ticked, it is struck
 * through. Saving the tick is the caller's job. `disabled` shows it as done
 * and not tickable, e.g. a grocery line with nothing left to buy.
 */
export function CheckLine({
  checked,
  onChange,
  title,
  detail,
  disabled = false,
}: {
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
  title: ReactNode;
  detail?: ReactNode;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-disabled={disabled || undefined}
      className="cp-check-line"
      onClick={() => {
        if (!disabled) onChange(!checked);
      }}
    >
      <span className="cp-check-line__box" aria-hidden="true">
        {checked && <Icon name="check" size={16} />}
      </span>
      <span className="cp-check-line__text">
        <span className="cp-check-line__title">{title}</span>
        {detail && <span className="cp-check-line__detail">{detail}</span>}
      </span>
    </button>
  );
}
