import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { MouseEvent, ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Link, type LinkProps } from 'react-router';
import { Button, IconButton, type ButtonSize, type ButtonVariant } from './Button';
import { Icon, type IconName } from './icons';

export interface MenuItem {
  label: string;
  /** A second, quieter line under the label: "Yesterday" over that dinner's dishes. */
  detail?: string;
  /** What it does. On a link, it runs as the link is followed. */
  onSelect?: () => void;
  /** A place to go, in place of something to do: the item is a link. */
  to?: LinkProps['to'];
  /** Anything else the link needs (router state). */
  link?: Omit<LinkProps, 'to' | 'className' | 'children' | 'role' | 'onClick'>;
  icon?: IconName;
  danger?: boolean;
}

/** A button with words, in place of the "more" button: "3 to rate". */
export interface MenuButton {
  text: ReactNode;
  icon?: IconName;
  variant?: ButtonVariant;
  size?: ButtonSize;
}

/** The gap between the button and its list. */
const GAP = 4;
/** The list keeps at least this far from the window's edges. */
const EDGE = 8;

/**
 * A "more" button that opens a short list of actions. With `button` it is a
 * button with words of its own, and an item with `to` is a link: a count that
 * opens a short list of places to go (design 6.1, Still to rate).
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
  button,
}: {
  items: MenuItem[];
  /** Names the list, and the "more" button when that is the button. */
  label?: string;
  align?: 'start' | 'end';
  tone?: 'plain' | 'onphoto';
  button?: MenuButton;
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

  const popup = {
    'aria-haspopup': 'menu' as const,
    'aria-expanded': open,
    'aria-controls': open ? id : undefined,
    onClick: (e: MouseEvent<HTMLButtonElement>) =>
      setHost(open ? null : (e.currentTarget.closest('dialog') ?? document.body)),
  };
  const detailed = items.some((item) => item.detail);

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
      {button ? (
        <Button variant={button.variant} size={button.size} icon={button.icon} {...popup}>
          {button.text}
        </Button>
      ) : (
        <IconButton icon="more" label={label} size="sm" tone={tone} {...popup} />
      )}
      {open &&
        createPortal(
          <ul
            id={id}
            ref={list}
            role="menu"
            aria-label={label}
            className={`cp-menu__list${detailed ? ' cp-menu__list--detailed' : ''}`}
            onKeyDown={onKeyDown}
          >
            {items.map((item) => {
              const className = `cp-menu__item${item.danger ? ' cp-menu__item--danger' : ''}`;
              const onClick = () => {
                close();
                item.onSelect?.();
              };
              const words = (
                <>
                  {item.icon && <Icon name={item.icon} size={18} />}
                  {item.detail ? (
                    <span className="cp-menu__words">
                      <span className="cp-menu__label">{item.label}</span>
                      <span className="cp-menu__detail">{item.detail}</span>
                    </span>
                  ) : (
                    item.label
                  )}
                </>
              );
              return (
                <li key={item.label} role="none">
                  {item.to !== undefined ? (
                    <Link
                      role="menuitem"
                      className={className}
                      to={item.to}
                      {...item.link}
                      onClick={onClick}
                    >
                      {words}
                    </Link>
                  ) : (
                    <button type="button" role="menuitem" className={className} onClick={onClick}>
                      {words}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>,
          host,
        )}
    </div>
  );
}
