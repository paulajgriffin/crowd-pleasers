import { useId, type ReactNode } from 'react';
import { Icon } from './icons';
import './Disclosure.css';

/**
 * A summary line that opens to show more under it, e.g. the grocery list's
 * dishes on a phone (design 6.11). The caller keeps whether it is open.
 */
export function Disclosure({
  summary,
  open,
  onToggle,
  children,
}: {
  summary: ReactNode;
  open: boolean;
  onToggle: (next: boolean) => void;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <div className={`cp-disclosure${open ? ' cp-disclosure--open' : ''}`}>
      <button
        type="button"
        className="cp-disclosure__summary"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => onToggle(!open)}
      >
        <span className="cp-disclosure__text">{summary}</span>
        <Icon className="cp-disclosure__chevron" name="chevron-down" size={20} />
      </button>
      {open && (
        <div id={id} className="cp-disclosure__body">
          {children}
        </div>
      )}
    </div>
  );
}
