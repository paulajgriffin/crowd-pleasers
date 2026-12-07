import type { ReactNode } from 'react';
import { Icon, type IconName } from './icons';

/** An on/off chip, e.g. "I made it". Saves on tap; saving is the caller's job. */
export function ToggleChip({
  pressed,
  onChange,
  icon,
  children,
  disabled,
}: {
  pressed: boolean;
  onChange: (next: boolean) => void;
  icon?: IconName;
  children: ReactNode;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      className="cp-toggle"
      aria-pressed={pressed}
      disabled={disabled}
      onClick={() => onChange(!pressed)}
    >
      <span className="cp-toggle__box" aria-hidden="true">
        {pressed ? <Icon name="check" size={16} /> : icon ? <Icon name={icon} size={16} /> : null}
      </span>
      {children}
    </button>
  );
}
