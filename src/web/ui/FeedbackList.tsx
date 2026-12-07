import type { PersonRef } from '../../shared/types';
import { Icon } from './icons';
import { Initial, Pill } from './Layout';
import { StarsDisplay } from './Stars';
import './FeedbackList.css';

export interface FeedbackListEntry {
  person: PersonRef;
  stars: number | null;
  comment: string;
  /** Shows a small "made it" mark when true. */
  madeIt?: boolean;
}

/**
 * Read-only feedback, one line per person: name, stars, "made it", comment.
 * The dish page's "This cook" (design 6.5) uses the default; its history uses
 * `compact` (smaller stars, no dividers). Filtering is the caller's job.
 */
export function FeedbackList({
  entries,
  compact,
}: {
  entries: FeedbackListEntry[];
  compact?: boolean;
}) {
  if (entries.length === 0) return null;
  return (
    <ul className={`cp-feedback${compact ? ' cp-feedback--compact' : ''}`}>
      {entries.map((f) => (
        <li key={f.person.id} className="cp-feedback__item">
          <Initial name={f.person.name} />
          <div className="cp-feedback__body">
            <div className="cp-feedback__line">
              <span className="cp-feedback__name">{f.person.name}</span>
              {f.stars != null && <StarsDisplay value={f.stars} size={compact ? 14 : 18} />}
              {f.madeIt && (
                <Pill tone="soft">
                  <Icon name="chef" size={14} />
                  made it
                </Pill>
              )}
            </div>
            {f.comment.trim() && <p className="cp-feedback__comment">“{f.comment.trim()}”</p>}
          </div>
        </li>
      ))}
    </ul>
  );
}
