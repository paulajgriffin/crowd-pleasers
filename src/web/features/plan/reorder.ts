/**
 * Press and hold to move and reorder dishes on a phone (design 6.1).
 *
 * Press and hold a card (HOLD_MS) and it lifts: drag it in the same touch.
 * Letting go leaves the Plan in Reorder mode, where each card has a ≡ handle
 * that drags at once, and the rest of the card scrolls the page as usual.
 * "Done" leaves Reorder mode. Touch and mouse events, no library.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { CookCard, PlanDay } from '../../../shared/types';
import { dropCheck, dropIndex } from './drag';

const HOLD_MS = 450;
/** A finger that moves this far before the hold ends is scrolling, not holding. */
const SLOP = 8;
/** How close to the top or bottom edge the page starts scrolling by itself. */
const EDGE = 80;
/** Edge scrolling at its fastest, in pixels a second (the same on 60 and 120 Hz screens). */
const MAX_SPEED = 900;

/** Where the lifted card would land: `index` among the day's other cards. */
export interface ReorderTarget {
  date: string;
  /** null where dropping changes nothing (its own place) or is refused. */
  index: number | null;
  ok: boolean;
}

export interface Lifted {
  cook: CookCard;
  width: number;
}

export interface PhoneReorder {
  /** Reorder mode: handles shown, taps on cards do nothing, Done to leave. */
  active: boolean;
  lifted: Lifted | null;
  target: ReorderTarget | null;
  /** The card being held, before it lifts. */
  pressing: string | null;
  /** On each card's wrapper: press and hold to lift (outside Reorder mode). */
  holdProps: (cook: CookCard) => {
    onTouchStart: (e: React.TouchEvent<HTMLElement>) => void;
    onMouseDown: (e: React.MouseEvent<HTMLElement>) => void;
    onContextMenu: (e: React.MouseEvent) => void;
  };
  /** On each card's ≡ handle in Reorder mode: drags at once. */
  handleProps: (cook: CookCard) => {
    onTouchStart: (e: React.TouchEvent<HTMLElement>) => void;
    onMouseDown: (e: React.MouseEvent<HTMLElement>) => void;
  };
  done: () => void;
}

export function usePhoneReorder({
  days,
  today,
  onMove,
}: {
  days: PlanDay[];
  today: string;
  onMove: (cook: CookCard, date: string, index: number) => void;
}): PhoneReorder {
  const [active, setActive] = useState(false);
  const [lifted, setLifted] = useState<Lifted | null>(null);
  const [target, setTarget] = useState<ReorderTarget | null>(null);
  const [pressing, setPressing] = useState<string | null>(null);

  // Live values for the window listeners, which outlive a render.
  const daysRef = useRef(days);
  const onMoveRef = useRef(onMove);
  useEffect(() => {
    daysRef.current = days;
    onMoveRef.current = onMove;
  });
  const drag = useRef<{ cook: CookCard; offsetX: number; offsetY: number } | null>(null);
  const pointer = useRef({ x: 0, y: 0 });
  const frame = useRef<number | null>(null);
  const cleanup = useRef<(() => void) | null>(null);

  /** The day and place under the pointer. */
  const targetAt = useCallback(
    (x: number, y: number): ReorderTarget | null => {
      const cook = drag.current?.cook;
      if (!cook) return null;
      const panel = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-date]');
      const date = panel?.dataset.date;
      const day = daysRef.current.find((d) => d.date === date);
      if (!panel || !day) return null;
      const check = dropCheck({ kind: 'cook', cook }, day, today);
      if (check && !check.ok) return { date: day.date, index: null, ok: false };
      const cards = [...panel.querySelectorAll('[data-cook-id]')].filter(
        (el) => el.getAttribute('data-cook-id') !== cook.id,
      );
      const index = dropIndex(cards, y);
      const own = day.cooks.findIndex((c) => c.id === cook.id);
      return { date: day.date, index: index === own ? null : index, ok: true };
    },
    [today],
  );

  const update = useCallback(() => {
    const { x, y } = pointer.current;
    const d = drag.current;
    if (!d) return;
    // The lifted card (PlanPage's .plan-ghost) follows the pointer without re-rendering.
    const ghost = document.querySelector<HTMLElement>('.plan-ghost');
    if (ghost) ghost.style.transform = `translate(${x - d.offsetX}px, ${y - d.offsetY}px)`;
    const next = targetAt(x, y);
    setTarget((prev) =>
      prev?.date === next?.date && prev?.index === next?.index && prev?.ok === next?.ok
        ? prev
        : next,
    );
  }, [targetAt]);

  const stop = useCallback(() => {
    cleanup.current?.();
    cleanup.current = null;
    drag.current = null;
    setLifted(null);
    setTarget(null);
    setPressing(null);
  }, []);

  const drop = useCallback(() => {
    const d = drag.current;
    const t = targetAt(pointer.current.x, pointer.current.y);
    stop();
    if (d && t?.ok && t.index !== null) onMoveRef.current(d.cook, t.date, t.index);
  }, [stop, targetAt]);

  /** Lift `card` (the card's wrapper) under the pointer and follow it. */
  const lift = useCallback(
    (cook: CookCard, card: Element, x: number, y: number) => {
      const r = card.getBoundingClientRect();
      drag.current = { cook, offsetX: x - r.left, offsetY: y - r.top };
      pointer.current = { x, y };
      setPressing(null);
      setLifted({ cook, width: r.width });
      setActive(true);
      navigator.vibrate?.(12); // Android; iPhone has no web vibration

      const onTouchMove = (e: TouchEvent) => {
        const t = e.touches[0];
        if (!t) return;
        e.preventDefault(); // the card moves, not the page
        pointer.current = { x: t.clientX, y: t.clientY };
        update();
      };
      const onMouseMove = (e: MouseEvent) => {
        pointer.current = { x: e.clientX, y: e.clientY };
        update();
      };
      const onKey = (e: KeyboardEvent) => {
        if (e.key === 'Escape') stop();
      };
      window.addEventListener('touchmove', onTouchMove, { passive: false });
      window.addEventListener('touchend', drop);
      window.addEventListener('touchcancel', stop);
      window.addEventListener('mousemove', onMouseMove);
      window.addEventListener('mouseup', drop);
      window.addEventListener('keydown', onKey);
      cleanup.current = () => {
        window.removeEventListener('touchmove', onTouchMove);
        window.removeEventListener('touchend', drop);
        window.removeEventListener('touchcancel', stop);
        window.removeEventListener('mousemove', onMouseMove);
        window.removeEventListener('mouseup', drop);
        window.removeEventListener('keydown', onKey);
        if (frame.current !== null) cancelAnimationFrame(frame.current);
        frame.current = null;
      };
      // Scroll the page while the lifted card is held near the top or bottom edge.
      let last = performance.now();
      const autoScroll = (now: number) => {
        const dt = Math.min(now - last, 100) / 1000;
        last = now;
        if (!drag.current) {
          frame.current = null;
          return;
        }
        const { y: py } = pointer.current;
        const top = EDGE + 56; // under the app's top bar
        const bottom = window.innerHeight - EDGE - 72; // above the Reorder bar
        let dy = 0;
        if (py < top) dy = -Math.min(1, (top - py) / EDGE) * MAX_SPEED * dt;
        else if (py > bottom) dy = Math.min(1, (py - bottom) / EDGE) * MAX_SPEED * dt;
        if (dy !== 0) {
          window.scrollBy(0, dy);
          update();
        }
        frame.current = requestAnimationFrame(autoScroll);
      };
      // The ghost renders on the next frame; place it, then start edge scrolling.
      requestAnimationFrame(() => {
        update();
        last = performance.now();
        frame.current = requestAnimationFrame(autoScroll);
      });
    },
    [drop, stop, update],
  );

  /** Press and hold: lift after HOLD_MS unless the pointer moves (a scroll) or lets go. */
  const hold = useCallback(
    (cook: CookCard, card: Element, x: number, y: number) => {
      cleanup.current?.();
      setPressing(cook.id);
      pointer.current = { x, y };
      const timer = setTimeout(() => {
        cleanup.current?.();
        lift(cook, card, pointer.current.x, pointer.current.y);
      }, HOLD_MS);
      const moved = (cx: number, cy: number) => {
        pointer.current = { x: cx, y: cy };
        if (Math.hypot(cx - x, cy - y) > SLOP) cancel();
      };
      const onTouchMove = (e: TouchEvent) => {
        const t = e.touches[0];
        if (t) moved(t.clientX, t.clientY);
      };
      const onMouseMove = (e: MouseEvent) => moved(e.clientX, e.clientY);
      const cancel = () => {
        cleanup.current?.();
        cleanup.current = null;
        setPressing(null);
      };
      window.addEventListener('touchmove', onTouchMove, { passive: true });
      window.addEventListener('touchend', cancel);
      window.addEventListener('touchcancel', cancel);
      window.addEventListener('scroll', cancel, { passive: true });
      window.addEventListener('mousemove', onMouseMove);
      window.addEventListener('mouseup', cancel);
      cleanup.current = () => {
        clearTimeout(timer);
        window.removeEventListener('touchmove', onTouchMove);
        window.removeEventListener('touchend', cancel);
        window.removeEventListener('touchcancel', cancel);
        window.removeEventListener('scroll', cancel);
        window.removeEventListener('mousemove', onMouseMove);
        window.removeEventListener('mouseup', cancel);
      };
    },
    [lift],
  );

  useEffect(() => () => cleanup.current?.(), []);

  // A touch can only be kept from scrolling if a blocking listener was there
  // when it began, so this one is always on and blocks only while a card is lifted.
  useEffect(() => {
    const guard = (e: TouchEvent) => {
      if (drag.current && e.cancelable) e.preventDefault();
    };
    window.addEventListener('touchmove', guard, { passive: false });
    return () => window.removeEventListener('touchmove', guard);
  }, []);

  // Escape also leaves Reorder mode (a keyboard at phone width, or testing).
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !drag.current) setActive(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active]);

  const cardOf = (e: React.SyntheticEvent<HTMLElement>) =>
    e.currentTarget.closest('[data-cook-id]') ?? e.currentTarget;
  /**
   * A press on the card itself, not its menu button, an open menu or a dialog.
   * React passes events from those (even portalled ones) up through the card.
   */
  const onCard = (e: React.SyntheticEvent<Element>) => {
    const el = e.target as Element;
    return (
      e.currentTarget.contains(el) &&
      !el.closest('button, [role="menu"], [role="dialog"], dialog, input, textarea')
    );
  };

  return {
    active,
    lifted,
    target,
    pressing,
    holdProps: (cook) => ({
      onTouchStart: (e) => {
        const t = e.touches[0];
        if (!active && t && e.touches.length === 1 && onCard(e)) {
          hold(cook, cardOf(e), t.clientX, t.clientY);
        }
      },
      onMouseDown: (e) => {
        if (!active && e.button === 0 && onCard(e)) hold(cook, cardOf(e), e.clientX, e.clientY);
      },
      // The phone's own long-press menu (open link in new tab, copy…).
      onContextMenu: (e) => {
        if (onCard(e)) e.preventDefault();
      },
    }),
    handleProps: (cook) => ({
      onTouchStart: (e) => {
        const t = e.touches[0];
        if (t) lift(cook, cardOf(e), t.clientX, t.clientY);
      },
      onMouseDown: (e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        lift(cook, cardOf(e), e.clientX, e.clientY);
      },
    }),
    done: () => {
      stop();
      setActive(false);
    },
  };
}
