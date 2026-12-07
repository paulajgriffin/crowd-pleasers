import type { ButtonHTMLAttributes } from 'react';
import { Icon, type IconName } from './icons';

/**
 * A dashed area that adds something where nothing is yet: a day of the
 * desktop Plan with nothing on it ("Nothing planned", which picks the day),
 * and the recipe box's row that adds the searched text as a new dish (design
 * 6.1). `icon={null}` leaves the plus off; `align="start"` puts the text at
 * the start, as a line, instead of the middle.
 */
export function AddSlot({
  children,
  className,
  icon = 'plus',
  align = 'center',
  ...rest
}: {
  icon?: IconName | null;
  align?: 'center' | 'start';
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className={['cp-add-slot', align === 'start' && 'cp-add-slot--start', className]
        .filter(Boolean)
        .join(' ')}
      {...rest}
    >
      {icon && <Icon name={icon} size={18} />}
      {children}
    </button>
  );
}
