import { Icon } from './icons';

const STARS = [1, 2, 3, 4, 5] as const;

/**
 * Tap-to-rate stars. Tapping a star sets that rating; tapping the current
 * rating again clears it (design 6.2). Saving is the caller's job.
 */
export function StarsInput({
  value,
  onChange,
  label,
  size = 'lg',
  disabled,
}: {
  value: number | null;
  onChange: (next: number | null) => void;
  /** Accessible name for the group, e.g. "Theo's rating for Ravioli". */
  label: string;
  size?: 'lg' | 'md';
  disabled?: boolean;
}) {
  return (
    <div className={`cp-stars cp-stars--${size}`} role="group" aria-label={label}>
      {STARS.map((n) => {
        const on = value != null && n <= value;
        return (
          <button
            key={n}
            type="button"
            className="cp-star-btn"
            data-on={on}
            aria-pressed={value === n}
            aria-label={
              value === n
                ? `${n} star${n > 1 ? 's' : ''}, tap to clear`
                : `${n} star${n > 1 ? 's' : ''}`
            }
            disabled={disabled}
            onClick={() => onChange(value === n ? null : n)}
          >
            <Icon name="star" size={size === 'lg' ? 40 : 28} />
          </button>
        );
      })}
    </div>
  );
}

/** Read-only stars. Fractional values fill partially (an average of 4.3). */
export function StarsDisplay({ value, size = 16 }: { value: number | null; size?: number }) {
  const pct = value == null ? 0 : Math.max(0, Math.min(1, value / 5)) * 100;
  const row = STARS.map((n) => <Icon key={n} name="star" size={size} />);
  return (
    <span
      className="cp-stars-display"
      role="img"
      aria-label={value == null ? 'Not rated' : `${value} out of 5 stars`}
    >
      {row}
      <span className="cp-stars-display__fill" style={{ width: `${pct}%` }}>
        {row}
      </span>
    </span>
  );
}

/**
 * An average with its count: "★ 4.3 (3)". With no ratings, a quiet "No ratings yet".
 * `count` is omitted when `showCount` is false.
 */
export function Score({
  average,
  count,
  size = 'md',
  showCount = true,
  emptyText = 'No ratings yet',
}: {
  average: number | null;
  count?: number;
  size?: 'md' | 'lg';
  showCount?: boolean;
  emptyText?: string;
}) {
  if (average == null) {
    return (
      <span className={`cp-score cp-score--none${size === 'lg' ? ' cp-score--lg' : ''}`}>
        {emptyText}
      </span>
    );
  }
  return (
    <span
      className={`cp-score${size === 'lg' ? ' cp-score--lg' : ''}`}
      aria-label={`Average ${average.toFixed(1)} out of 5${count != null ? `, ${count} rating${count === 1 ? '' : 's'}` : ''}`}
    >
      <Icon className="cp-score__star" name="star" size={size === 'lg' ? 24 : 15} />
      <span aria-hidden="true">{average.toFixed(1)}</span>
      {showCount && count != null && (
        <span className="cp-score__count" aria-hidden="true">
          ({count})
        </span>
      )}
    </span>
  );
}
