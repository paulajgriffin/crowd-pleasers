import { Icon } from './icons';
import './Stepper.css';

/**
 * A − value + control for stepping through a short list of values, e.g. a
 * dish's multiplier on the grocery list (design 6.11). The caller keeps the
 * value; `muted` dims it (Skip).
 */
export function Stepper({
  label,
  value,
  onDecrement,
  onIncrement,
  canDecrement = true,
  canIncrement = true,
  muted = false,
}: {
  /** Accessible name for the group, e.g. "Black bean soup amount". */
  label: string;
  value: string;
  onDecrement: () => void;
  onIncrement: () => void;
  canDecrement?: boolean;
  canIncrement?: boolean;
  muted?: boolean;
}) {
  return (
    <div
      className={`cp-stepper${muted ? ' cp-stepper--muted' : ''}`}
      role="group"
      aria-label={label}
    >
      <button
        type="button"
        className="cp-stepper__btn"
        aria-label="Less"
        disabled={!canDecrement}
        onClick={onDecrement}
      >
        <Icon name="minus" size={18} />
      </button>
      <output className="cp-stepper__value" aria-live="polite">
        {value}
      </output>
      <button
        type="button"
        className="cp-stepper__btn"
        aria-label="More"
        disabled={!canIncrement}
        onClick={onIncrement}
      >
        <Icon name="plus" size={18} />
      </button>
    </div>
  );
}
