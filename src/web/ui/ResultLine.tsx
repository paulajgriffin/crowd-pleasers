import type { ReactNode } from 'react';
import { Icon, type IconName } from './icons';
import './ResultLine.css';

/**
 * The content of one search result (a SearchBox option): a small picture,
 * a title and a meta line. Give either `media` (e.g. a thumb PhotoTile) or
 * `icon` (drawn in a soft accent square, for rows like "+ Add as a new dish").
 *
 * In a narrow box the meta line moves under the
 * picture so it is not squeezed.
 */
export function ResultLine({
  media,
  icon,
  title,
  meta,
}: {
  media?: ReactNode;
  icon?: IconName;
  title: ReactNode;
  meta?: ReactNode;
}) {
  return (
    <div className="cp-result">
      <div className="cp-result__grid">
        <div className={`cp-result__media${icon ? ' cp-result__media--icon' : ''}`}>
          {icon ? <Icon name={icon} size={20} /> : media}
        </div>
        <div className="cp-result__title">{title}</div>
        {meta && <div className="cp-result__meta">{meta}</div>}
      </div>
    </div>
  );
}
