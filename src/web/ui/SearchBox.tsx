import { useId, useRef, useState, type ReactNode } from 'react';
import { Icon } from './icons';

export interface SearchResult {
  key: string;
  content: ReactNode;
  /** Shown but not pickable (e.g. "already on this day"). */
  disabled?: boolean;
  onPick: () => void;
}

/**
 * A search field with a results list under it (a combobox). Arrow keys move
 * the highlight, Enter picks the highlighted or first pickable result, Escape
 * or moving focus out calls `onDismiss` (Escape only, with
 * `dismissOnBlur={false}`, e.g. inside a Dialog). Filtering is the caller's job.
 */
export function SearchBox({
  value,
  onChange,
  results,
  label,
  placeholder,
  autoFocus,
  onDismiss,
  dismissOnBlur = true,
  emptyText,
  busy,
}: {
  value: string;
  onChange: (value: string) => void;
  results: SearchResult[];
  /** Accessible name for the field; not shown. */
  label: string;
  placeholder?: string;
  autoFocus?: boolean;
  onDismiss?: () => void;
  /** Whether moving focus out of the field and its results calls `onDismiss`. */
  dismissOnBlur?: boolean;
  /** Shown when there are no results and the field is not empty. */
  emptyText?: string;
  busy?: boolean;
}) {
  const id = useId();
  const listId = `${id}-list`;
  const rootRef = useRef<HTMLDivElement>(null);
  const firstPickable = results.findIndex((r) => !r.disabled);
  const resultsKey = results.map((r) => `${r.key}:${r.disabled ? 0 : 1}`).join('|');

  // Highlight the first pickable result whenever the results change.
  const [highlight, setHighlight] = useState({ key: resultsKey, index: firstPickable });
  if (highlight.key !== resultsKey) setHighlight({ key: resultsKey, index: firstPickable });
  const active = highlight.key === resultsKey ? highlight.index : firstPickable;
  const setActive = (index: number) => setHighlight({ key: resultsKey, index });

  const move = (dir: 1 | -1) => {
    if (results.length === 0) return;
    let i = active;
    for (let step = 0; step < results.length; step++) {
      i = (i + dir + results.length) % results.length;
      if (!results[i]!.disabled) break;
    }
    setActive(i);
  };

  const showList = value.trim() !== '' || results.length > 0;

  return (
    <div
      ref={rootRef}
      className="cp-search"
      onBlur={(e) => {
        if (
          onDismiss &&
          dismissOnBlur &&
          !rootRef.current?.contains(e.relatedTarget as Node | null)
        )
          onDismiss();
      }}
    >
      <div className="cp-search__input-wrap">
        <Icon className="cp-search__icon" name="search" size={18} />
        <input
          className="cp-input cp-search__input"
          type="search"
          role="combobox"
          aria-label={label}
          aria-expanded={showList}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={active >= 0 ? `${id}-opt-${active}` : undefined}
          aria-busy={busy || undefined}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="go"
          placeholder={placeholder}
          autoFocus={autoFocus}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              move(1);
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              move(-1);
            } else if (e.key === 'Enter') {
              e.preventDefault();
              const pick = results[active] ?? results[firstPickable];
              if (pick && !pick.disabled) pick.onPick();
            } else if (e.key === 'Escape') {
              e.preventDefault();
              onDismiss?.();
            }
          }}
        />
      </div>
      {showList && (
        <ul id={listId} role="listbox" aria-label={label} className="cp-search__list">
          {results.map((r, i) => (
            <li
              key={r.key}
              id={`${id}-opt-${i}`}
              role="option"
              aria-selected={i === active}
              aria-disabled={r.disabled || undefined}
              className="cp-search__option"
              // Keep focus in the field so blur does not dismiss before the pick.
              onMouseDown={(e) => e.preventDefault()}
              // Move, not enter: a list opening under a still pointer must not steal Enter.
              onMouseMove={() => !r.disabled && i !== active && setActive(i)}
              onClick={() => !r.disabled && r.onPick()}
            >
              {r.content}
            </li>
          ))}
          {results.length === 0 && emptyText && <li className="cp-search__empty">{emptyText}</li>}
        </ul>
      )}
    </div>
  );
}
