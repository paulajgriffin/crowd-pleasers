import type { CSSProperties, ReactNode } from 'react';
import { Link } from 'react-router';
import { Button } from './Button';
import { Icon, type IconName } from './icons';
import { initialOf, tintFor } from './Photo';

const gapStyle = (gap?: number) =>
  gap != null ? ({ '--gap': `var(--space-${gap})` } as CSSProperties) : undefined;

/** Vertical stack. `gap` is a step on the space scale (1–12). */
export function Stack({
  gap,
  children,
}: {
  gap?: 1 | 2 | 3 | 4 | 5 | 6 | 8 | 10 | 12;
  children: ReactNode;
}) {
  return (
    <div className="cp-stack" style={gapStyle(gap)}>
      {children}
    </div>
  );
}

/** Horizontal, wrapping row. */
export function Row({ gap, children }: { gap?: 1 | 2 | 3 | 4 | 5 | 6 | 8; children: ReactNode }) {
  return (
    <div className="cp-row" style={gapStyle(gap)}>
      {children}
    </div>
  );
}

export function Card({ children, padded = true }: { children: ReactNode; padded?: boolean }) {
  return <div className={`cp-card${padded ? ' cp-card--padded' : ''}`}>{children}</div>;
}

/**
 * Page title block: optional back link and eyebrow, title, actions on the right.
 * Links in the eyebrow keep its look and underline when pointed at.
 * `compact` is a shorter block with a smaller title, for a page that needs its
 * height for what is under it (the desktop Plan's days). `quiet` keeps the title
 * smaller, for a page whose title is not what it shows off (a form).
 */
export function PageHeader({
  title,
  eyebrow,
  back,
  actions,
  compact,
  quiet,
}: {
  title: ReactNode;
  eyebrow?: ReactNode;
  back?: { to: string; label: string };
  actions?: ReactNode;
  compact?: boolean;
  quiet?: boolean;
}) {
  return (
    <header
      className={`cp-page-header${compact ? ' cp-page-header--compact' : ''}${quiet ? ' cp-page-header--quiet' : ''}`}
    >
      <div className="cp-page-header__titles">
        {back && (
          <Link to={back.to} className="cp-page-header__back">
            <Icon name="chevron-left" size={18} />
            {back.label}
          </Link>
        )}
        {eyebrow && <span className="cp-page-header__eyebrow">{eyebrow}</span>}
        <h1 className="cp-page-header__title">{title}</h1>
      </div>
      {actions && <div className="cp-page-header__actions">{actions}</div>}
    </header>
  );
}

/** Sticky header for full-screen editing pages (the rating sheet): title and Done. */
export function SheetHeader({
  title,
  subtitle,
  status,
  onDone,
  doneLabel = 'Done',
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  /** e.g. a SavedMark */
  status?: ReactNode;
  onDone: () => void;
  doneLabel?: string;
}) {
  return (
    // The bar spans the window; its content lines up with a centred reading column.
    <header className="cp-sheet-header">
      <div className="cp-sheet-header__inner">
        <div className="cp-sheet-header__titles">
          <h1 className="cp-sheet-header__title">{title}</h1>
          {subtitle && <div className="cp-sheet-header__subtitle">{subtitle}</div>}
        </div>
        {status}
        <Button variant="primary" onClick={onDone}>
          {doneLabel}
        </Button>
      </div>
    </header>
  );
}

export function Section({
  title,
  actions,
  children,
}: {
  title: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="cp-section">
      <div className="cp-section__head">
        <h2 className="cp-section__title">{title}</h2>
        {actions}
      </div>
      {children}
    </section>
  );
}

/** A small label: "Today", "No feedback", "Never cooked". */
/** A small label. With `to` it is a link that looks the same and darkens when pointed at. */
export function Pill({
  tone = 'neutral',
  to,
  children,
}: {
  tone?: 'neutral' | 'accent' | 'soft' | 'muted';
  to?: string;
  children: ReactNode;
}) {
  if (to !== undefined) {
    return (
      <Link to={to} className={`cp-pill cp-pill--${tone} cp-pill--link`}>
        {children}
      </Link>
    );
  }
  return <span className={`cp-pill cp-pill--${tone}`}>{children}</span>;
}

export function EmptyState({
  icon,
  title,
  body,
  action,
}: {
  icon?: IconName;
  title: string;
  body?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="cp-empty">
      {icon && <Icon className="cp-empty__icon" name={icon} size={48} />}
      <h2 className="cp-empty__title">{title}</h2>
      {body && <p>{body}</p>}
      {action}
    </div>
  );
}

export function Loading({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="cp-loading" role="status">
      <span className="cp-btn__spinner" aria-hidden="true" />
      {label}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="cp-error" role="alert">
      <span>{message}</span>
      {onRetry && (
        <Button size="sm" variant="secondary" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}

/** A person's initial in a tinted circle. */
export function Initial({ name, size = 'md' }: { name: string; size?: 'md' | 'lg' }) {
  const t = tintFor(name);
  return (
    <span
      className={`cp-initial${size === 'lg' ? ' cp-initial--lg' : ''}`}
      style={{ background: `var(--tint-${t}-bg)`, color: `var(--tint-${t}-ink)` }}
      aria-hidden="true"
    >
      {initialOf(name)}
    </span>
  );
}

/** The header chip showing who you are. Tapping it reopens "Who are you?". */
export function NameChip({ name, onClick }: { name: string; onClick: () => void }) {
  return (
    <button
      type="button"
      className="cp-name-chip"
      onClick={onClick}
      aria-label={`You are ${name}. Change who you are`}
    >
      <Initial name={name} />
      {name}
    </button>
  );
}

export type SaveState = 'idle' | 'saving' | 'saved' | 'error';

/** The small "Saved" confirmation for autosaving controls. */
export function SavedMark({ state }: { state: SaveState }) {
  return (
    <span className={`cp-saved cp-saved--${state}`} role="status" aria-live="polite">
      {state === 'saving' && 'Saving…'}
      {state === 'saved' && (
        <>
          <Icon name="check" size={14} /> Saved
        </>
      )}
      {state === 'error' && 'Not saved. Try again.'}
    </span>
  );
}
