import type { ReactNode } from 'react';
import { Icon, type IconName } from './icons';
import './DayNoteLine.css';

/**
 * A day note on the Plan (design 6.1): at the top of a day, for a night that
 * is not cooking ("Leftovers") or a special day ("Grandma visiting"), with an
 * optional menu at the end. In the phone list it looks like a dish card
 * without the picture or stars, its text the size of a dish card's name, so a
 * day with only a note still reads as planned. An optional icon (leftovers,
 * dining out) goes before the text.
 */
export function DayNoteLine({
  text,
  icon,
  menu,
  layout = 'row',
}: {
  text: string;
  /** Decoration only; screen readers skip it. */
  icon?: IconName;
  menu?: ReactNode;
  /**
   * `row` in the phone list, a card like the day's DishCards. `line` on the
   * desktop worktop: a quieter line on a sunk background, so it does not read
   * as one of the day's meal cards.
   */
  layout?: 'row' | 'line';
}) {
  return (
    <div className={`cp-daynote cp-daynote--${layout}`}>
      <span className="cp-daynote__body">
        {icon && <Icon name={icon} size={18} className="cp-daynote__icon" />}
        <span className="cp-daynote__text">{text}</span>
      </span>
      {menu && <div className="cp-daynote__menu">{menu}</div>}
    </div>
  );
}
