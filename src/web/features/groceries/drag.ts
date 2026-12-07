/**
 * Drag a grocery line to another shop section (design 6.11), for when the
 * word list puts a food in the wrong one. With a mouse, press and move; on a
 * phone, press and hold until the line lifts, then drag in the same touch, as
 * dishes are on the Plan (plan/reorder.ts). A quick tap still ticks the line,
 * and a drag never does. Touch and mouse events, no library.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { isShopSection, type GroceryLine, type ShopSection } from '../../../shared/groceries';

const HOLD_MS = 450;
/** A finger that moves this far before the hold ends is scrolling, not holding. */
const TOUCH_SLOP = 8;
/** A mouse that moves this far with its button down is dragging, not clicking. */
const MOUSE_SLOP = 6;
/** How close to the top or bottom edge the page starts scrolling by itself. */
const EDGE = 80;
const MAX_SPEED = 900;
/** The class of the ghost the page draws for the dragged line. */
export const GHOST_CLASS = 'groceries-ghost';

export interface LineDrag {
  /** The line being dragged, and the ghost's width. */
  dragging: { line: GroceryLine; width: number } | null;
  /** The section under the pointer. */
  over: ShopSection | null;
  /** On each line's wrapper. */
  lineProps: (line: GroceryLine) => {
    onTouchStart: (e: React.TouchEvent<HTMLElement>) => void;
    onMouseDown: (e: React.MouseEvent<HTMLElement>) => void;
    onContextMenu: (e: React.MouseEvent) => void;
  };
}

export function useLineDrag(onDrop: (line: GroceryLine, section: ShopSection) => void): LineDrag {
  const [dragging, setDragging] = useState<LineDrag['dragging']>(null);
  const [over, setOver] = useState<ShopSection | null>(null);
  const onDropRef = useRef(onDrop);
  useEffect(() => {
    onDropRef.current = onDrop;
  });
  const drag = useRef<{ line: GroceryLine; offsetX: number; offsetY: number } | null>(null);
  const pointer = useRef({ x: 0, y: 0 });
  const frame = useRef<number | null>(null);
  const cleanup = useRef<(() => void) | null>(null);

  const sectionAt = (x: number, y: number): ShopSection | null => {
    const key = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-drop-key]')
      ?.dataset.dropKey;
    return isShopSection(key) ? key : null;
  };

  const update = useCallback(() => {
    const d = drag.current;
    if (!d) return;
    const { x, y } = pointer.current;
    const ghost = document.querySelector<HTMLElement>(`.${GHOST_CLASS}`);
    if (ghost) ghost.style.transform = `translate(${x - d.offsetX}px, ${y - d.offsetY}px)`;
    setOver(sectionAt(x, y));
  }, []);

  const stop = useCallback(() => {
    cleanup.current?.();
    cleanup.current = null;
    drag.current = null;
    setDragging(null);
    setOver(null);
  }, []);

  /** The click a mouse or finger sends after letting go: not a tick. */
  const swallowClick = () => {
    const swallow = (e: MouseEvent) => {
      e.stopPropagation();
      e.preventDefault();
    };
    window.addEventListener('click', swallow, { capture: true, once: true });
    setTimeout(() => window.removeEventListener('click', swallow, { capture: true }), 600);
  };

  const drop = useCallback(() => {
    const d = drag.current;
    const section = sectionAt(pointer.current.x, pointer.current.y);
    stop();
    swallowClick();
    if (d && section && section !== d.line.section) onDropRef.current(d.line, section);
  }, [stop]);

  const lift = useCallback(
    (line: GroceryLine, el: Element, x: number, y: number) => {
      const r = el.getBoundingClientRect();
      drag.current = { line, offsetX: x - r.left, offsetY: y - r.top };
      pointer.current = { x, y };
      setDragging({ line, width: r.width });
      navigator.vibrate?.(12);

      const onTouchMove = (e: TouchEvent) => {
        const t = e.touches[0];
        if (!t) return;
        e.preventDefault();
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
      // Scroll the page while the line is held near the top or bottom edge.
      let last = performance.now();
      const autoScroll = (now: number) => {
        const dt = Math.min(now - last, 100) / 1000;
        last = now;
        if (!drag.current) {
          frame.current = null;
          return;
        }
        const py = pointer.current.y;
        const top = EDGE + 56;
        const bottom = window.innerHeight - EDGE - 64;
        let dy = 0;
        if (py < top) dy = -Math.min(1, (top - py) / EDGE) * MAX_SPEED * dt;
        else if (py > bottom) dy = Math.min(1, (py - bottom) / EDGE) * MAX_SPEED * dt;
        if (dy !== 0) {
          window.scrollBy(0, dy);
          update();
        }
        frame.current = requestAnimationFrame(autoScroll);
      };
      requestAnimationFrame(() => {
        update();
        last = performance.now();
        frame.current = requestAnimationFrame(autoScroll);
      });
    },
    [drop, stop, update],
  );

  /**
   * Wait to see whether a press is a drag: for a mouse, a move past MOUSE_SLOP;
   * for a finger, a hold of HOLD_MS without moving past TOUCH_SLOP (that is a scroll).
   */
  const press = useCallback(
    (line: GroceryLine, el: Element, x: number, y: number, touch: boolean) => {
      cleanup.current?.();
      pointer.current = { x, y };
      const cancel = () => {
        cleanup.current?.();
        cleanup.current = null;
      };
      const moved = (cx: number, cy: number) => {
        pointer.current = { x: cx, y: cy };
        const far = Math.hypot(cx - x, cy - y);
        if (touch && far > TOUCH_SLOP) cancel();
        if (!touch && far > MOUSE_SLOP) {
          cancel();
          lift(line, el, x, y);
          pointer.current = { x: cx, y: cy };
        }
      };
      const timer = touch
        ? setTimeout(() => {
            cancel();
            lift(line, el, pointer.current.x, pointer.current.y);
          }, HOLD_MS)
        : null;
      const onTouchMove = (e: TouchEvent) => {
        const t = e.touches[0];
        if (t) moved(t.clientX, t.clientY);
      };
      const onMouseMove = (e: MouseEvent) => moved(e.clientX, e.clientY);
      window.addEventListener('touchmove', onTouchMove, { passive: true });
      window.addEventListener('touchend', cancel);
      window.addEventListener('touchcancel', cancel);
      window.addEventListener('scroll', cancel, { passive: true });
      window.addEventListener('mousemove', onMouseMove);
      window.addEventListener('mouseup', cancel);
      cleanup.current = () => {
        if (timer) clearTimeout(timer);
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
  // when it began, so this one is always on and blocks only while a line is lifted.
  useEffect(() => {
    const guard = (e: TouchEvent) => {
      if (drag.current && e.cancelable) e.preventDefault();
    };
    window.addEventListener('touchmove', guard, { passive: false });
    return () => window.removeEventListener('touchmove', guard);
  }, []);

  /** A press on the line itself, not its Remove button. */
  const onLine = (e: React.SyntheticEvent<Element>) => {
    const el = e.target as Element;
    return !el.closest('[data-no-drag]');
  };

  return {
    dragging,
    over,
    lineProps: (line) => ({
      onTouchStart: (e) => {
        const t = e.touches[0];
        if (t && e.touches.length === 1 && onLine(e)) {
          press(line, e.currentTarget, t.clientX, t.clientY, true);
        }
      },
      onMouseDown: (e) => {
        // A touch also sends mouse events after it; those are not a mouse drag.
        if (e.button !== 0 || !onLine(e) || drag.current) return;
        press(line, e.currentTarget, e.clientX, e.clientY, false);
      },
      // The phone's own long-press menu.
      onContextMenu: (e) => {
        if (onLine(e)) e.preventDefault();
      },
    }),
  };
}
