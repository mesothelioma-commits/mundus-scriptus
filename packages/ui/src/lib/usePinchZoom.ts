import { useEffect, useRef, type RefObject } from 'react';

interface Point {
  clientX: number;
  clientY: number;
}

export function distance(a: Point, b: Point): number {
  return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
}

export function midpoint(a: Point, b: Point): { x: number; y: number } {
  return { x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 };
}

/**
 * How much to zoom for a pinch that went from `from` to `to` pixels apart, or null while the
 * change is too small to bother re-rendering for (`step` is the smallest relative change).
 */
export function pinchFactor(from: number, to: number, step = 0.04): number | null {
  if (from <= 0 || to <= 0) return null;
  const f = to / from;
  return Math.abs(f - 1) < step ? null : f;
}

/**
 * Two-finger pinch on a scrolling chart (family tree, timeline, org chart) zooms it, instead of
 * zooming the whole page. One finger still scrolls as usual. `onZoom` gets the factor since the
 * last call and the point between the fingers, relative to the element.
 */
export function usePinchZoom(
  ref: RefObject<HTMLElement | null>,
  onZoom: (factor: number, at: { x: number; y: number }) => void,
) {
  const latest = useRef(onZoom);
  useEffect(() => {
    latest.current = onZoom;
  });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let last: number | null = null;
    const start = (e: TouchEvent) => {
      if (e.touches.length === 2) last = distance(e.touches[0]!, e.touches[1]!);
    };
    const move = (e: TouchEvent) => {
      if (e.touches.length !== 2 || last === null) return;
      e.preventDefault();
      const d = distance(e.touches[0]!, e.touches[1]!);
      const f = pinchFactor(last, d);
      if (f === null) return;
      last = d;
      const r = el.getBoundingClientRect();
      const m = midpoint(e.touches[0]!, e.touches[1]!);
      latest.current(f, { x: m.x - r.left, y: m.y - r.top });
    };
    const end = (e: TouchEvent) => {
      if (e.touches.length < 2) last = null;
    };
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchmove', move, { passive: false });
    el.addEventListener('touchend', end);
    el.addEventListener('touchcancel', end);
    return () => {
      el.removeEventListener('touchstart', start);
      el.removeEventListener('touchmove', move);
      el.removeEventListener('touchend', end);
      el.removeEventListener('touchcancel', end);
    };
  }, [ref]);
}
