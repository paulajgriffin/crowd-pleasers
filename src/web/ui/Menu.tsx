import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { IconButton } from './Button';
import { Icon, type IconName } from './icons';

export interface MenuItem {
  label: string;
  onSelect: () => void;
  icon?: IconName;
  danger?: boolean;
}

/** The gap between the button and its list. */
const GAP = 4;
/** The list keeps at least this far from the window's edges. */
const EDGE = 8;

/**
 * A "more" button that opens a short list of actions.
 *
 * The list opens over the page, not inside whatever contains the button, so a
 * scrolling or clipping container never cuts it off. It opens under the
 * button, or above it when there is not room below (near the bottom of the
 * window), and follows the button if the page scrolls. Inside a modal dialog
 * it stays in that dialog, which is drawn over everything else.
 *
 * Opening it moves focus to the first action; the arrow keys move between
 * actions, and Escape or Tab closes it and returns to the button.
 */
export function Menu({
  items,
  label = 'More actions',
  align = 'end',
  tone,
}: {
  items: MenuItem[];
  label?: string;
  align?: 'start' | 'end';
  tone?: 'plain' | 'onphoto';
}) {
  // Where the open list is drawn: the page, or the dialog the button is in. Null while closed.
  const [host, setHost] = useState<Element | null>(null);
  const open = host !== null;
  const anchor = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const id = useId();

  const close = (refocus = false) => {
    setHost(null);
    if (refocus) anchor.current?.querySelector('button')?.focus();
  };

  // Place the list against the button before it is painted, and keep it there.
  useLayoutEffect(() => {
    if (!open) return;
    /** False once the button has scrolled out of the window: nothing to hang the list on. */
    const place = (): boolean => {
      const el = list.current;
      const button = anchor.current?.getBoundingClientRect();
      if (!el || !button) return false;
      const viewW = document.documentElement.clientWidth;
      const viewH = window.innerHeight;
      if (button.bottom < 0 || button.top > viewH) return false;
      // Exact sizes and places, not rounded: the list sits where it would in the button's box.
      const { width: w, height: h } = el.getBoundingClientRect();
      const below = viewH - button.bottom - GAP - EDGE;
      const above = button.top - GAP - EDGE;
      const up = h > below && above > below;
      const top = up ? button.top - GAP - h : button.bottom + GAP;
      const left = align === 'end' ? button.right - w : button.left;
      el.style.top = `${Math.max(EDGE, top)}px`;
      el.style.left = `${Math.max(EDGE, Math.min(left, viewW - w - EDGE))}px`;
      el.dataset.side = up ? 'up' : 'down';
      return true;
    };
    place();
    list.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus({ preventScroll: true });
    const follow = () => {
      if (!place()) setHost(null);
    };
    // Capture: scrolling inside any container moves the button too.
    window.addEventListener('scroll', follow, true);
    window.addEventListener('resize', follow);
    return () => {
      window.removeEventListener('scroll', follow, true);
      window.removeEventListener('resize', follow);
    };
  }, [open, align]);

  // A press anywhere else closes it.
  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      const target = e.target as Node;
      if (!anchor.current?.contains(target) && !list.current?.contains(target)) setHost(null);
    };
    document.addEventListener('pointerdown', onPointer);
    return () => document.removeEventListener('pointerdown', onPointer);
  }, [open]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape' || e.key === 'Tab') {
      // Handled here: Escape must not also close whatever is behind the menu.
      e.preventDefault();
      e.stopPropagation();
      close(true);
      return;
    }
    const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
    const edge = e.key === 'Home' ? 0 : e.key === 'End' ? -1 : null;
    if (step === 0 && edge === null) return;
    e.preventDefault();
    const all = [...(list.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];
    const at = all.indexOf(document.activeElement as HTMLElement);
    const next = edge !== null ? all.at(edge) : all[(at + step + all.length) % all.length];
    next?.focus();
  };

  return (
    <div
      ref={anchor}
      className="cp-menu"
      onKeyDown={(e) => {
        if (open && e.key === 'Escape') {
          e.stopPropagation();
          close(true);
        }
      }}
    >
      <IconButton
        icon="more"
        label={label}
        size="sm"
        tone={tone}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={(e) => setHost(open ? null : (e.currentTarget.closest('dialog') ?? document.body))}
      />
      {open &&
        createPortal(
          <ul
            id={id}
            ref={list}
            role="menu"
            aria-label={label}
            className="cp-menu__list"
            onKeyDown={onKeyDown}
          >
            {items.map((item) => (
              <li key={item.label} role="none">
                <button
                  type="button"
                  role="menuitem"
                  className={`cp-menu__item${item.danger ? ' cp-menu__item--danger' : ''}`}
                  onClick={() => {
                    close();
                    item.onSelect();
                  }}
                >
                  {item.icon && <Icon name={item.icon} size={18} />}
                  {item.label}
                </button>
              </li>
            ))}
          </ul>,
          host,
        )}
    </div>
  );
}
