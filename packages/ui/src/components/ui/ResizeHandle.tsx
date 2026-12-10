import { useRef, type KeyboardEvent, type PointerEvent } from 'react';
import { cn } from '@/lib/cn';

/** The writing area never gets narrower than this while a side bar is dragged wider. */
export const MIN_MAIN_WIDTH = 360;

/**
 * Keep a dragged width within its limits and leave `room` pixels for everything else
 * (an upper limit that wins over `min` only when there is no space at all).
 */
export function clampWidth(px: number, min: number, max: number, room = Infinity): number {
  return Math.round(Math.max(Math.min(min, room), Math.min(px, max, room)));
}

/**
 * A drag handle on the inner edge of a side bar. `side` is the edge it sits on: a handle on
 * the right edge widens its bar when dragged right, one on the left edge when dragged left.
 * Arrow keys nudge it, Home/End jump to the limits, double-click restores the default.
 */
export function ResizeHandle({
  label,
  side,
  width,
  min,
  max,
  onChange,
  onReset,
}: {
  label: string;
  side: 'left' | 'right';
  /** Current width in pixels, or null before it is known. */
  width: number | null;
  min: number;
  max: number;
  onChange: (px: number) => void;
  onReset: () => void;
}) {
  const drag = useRef<{ x: number; width: number; room: number } | null>(null);
  const sign = side === 'right' ? 1 : -1;

  /** The bar's current width, measured when the stored one isn't set yet. */
  const current = (el: HTMLElement) => width ?? el.parentElement?.offsetWidth ?? min;

  /** The widest the bar may get without squeezing the writing area below its minimum. */
  const room = (barWidth: number) => {
    const area =
      document.querySelector<HTMLElement>('[data-writing-area]') ??
      document.querySelector<HTMLElement>('main');
    return area ? barWidth + Math.max(0, area.offsetWidth - MIN_MAIN_WIDTH) : Infinity;
  };
  const set = (px: number, barWidth: number, limit = room(barWidth)) =>
    onChange(clampWidth(px, min, max, limit));

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const w = current(e.currentTarget);
    drag.current = { x: e.clientX, width: w, room: room(w) };
    document.body.classList.add('is-resizing');
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    const { x, width: start, room: limit } = drag.current;
    set(start + sign * (e.clientX - x), start, limit);
  };
  const end = (e: PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    drag.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId))
      e.currentTarget.releasePointerCapture(e.pointerId);
    document.body.classList.remove('is-resizing');
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const w = current(e.currentTarget);
    const step = e.shiftKey ? 64 : 16;
    const moves: Record<string, number> = {
      ArrowRight: w + sign * step,
      ArrowLeft: w - sign * step,
      Home: min,
      End: max,
    };
    if (!(e.key in moves)) return;
    e.preventDefault();
    set(moves[e.key]!, w);
  };

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      aria-valuenow={width ?? undefined}
      aria-valuemin={min}
      aria-valuemax={max}
      tabIndex={0}
      title="Drag to resize. Double-click to restore."
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={end}
      onPointerCancel={end}
      onDoubleClick={onReset}
      onKeyDown={onKeyDown}
      className={cn(
        'resize-handle absolute top-0 bottom-0 z-10 w-1.5 cursor-col-resize outline-none touch:w-4 touch-none',
        side === 'right' ? '-right-[3px] touch:-right-2' : '-left-[3px] touch:-left-2',
      )}
    />
  );
}
