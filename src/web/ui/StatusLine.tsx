import type { ReactNode } from 'react';
import { Icon, type IconName } from './icons';

/**
 * A one-line confirmation at the top of a page ("Saved Ravioli to Dishes",
 * "Hidden Ravioli · Undo"), announced to screen readers. `ok` is the green of
 * a done thing; `plain` is for news that is not a success ("You already have
 * a dish called…"). Links and an Undo button go in `children` or `action`.
 */
export function StatusLine({
  children,
  action,
  icon = 'check',
  tone = 'ok',
}: {
  children: ReactNode;
  action?: ReactNode;
  icon?: IconName | null;
  tone?: 'ok' | 'plain';
}) {
  return (
    <div className={`cp-status cp-status--${tone}`} role="status">
      {icon && <Icon name={icon} size={18} />}
      <span className="cp-status__text">{children}</span>
      {action && <span className="cp-status__action">{action}</span>}
    </div>
  );
}
