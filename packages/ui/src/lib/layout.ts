import { useSyncExternalStore } from 'react';

/**
 * Which layout the screen gets. Widths match Tailwind's own breakpoints (rem, so a bigger UI
 * scale switches sooner):
 *   compact   < 40rem   phones held upright, a foldable's cover screen
 *   medium    40–64rem  foldables opened, small tablets, phones on their side
 *   expanded  ≥ 64rem   desktop and big tablets: the layout as it always was
 * `short` is a very low screen (a phone on its side); `touch` means a finger is the main
 * pointer; `fold` is set when a foldable reports two screens side by side.
 */
export type LayoutSize = 'compact' | 'medium' | 'expanded';

export interface Layout {
  size: LayoutSize;
  short: boolean;
  touch: boolean;
  /** Two screens side by side: where the first ends and the second starts, in CSS px. */
  fold: { start: number; end: number } | null;
}

export const QUERIES = {
  medium: '(min-width: 40rem)',
  expanded: '(min-width: 64rem)',
  short: '(max-height: 31.25rem)',
  touch: '(pointer: coarse)',
  fold: '(horizontal-viewport-segments: 2)',
} as const;

const DESKTOP: Layout = { size: 'expanded', short: false, touch: false, fold: null };

function match(query: string): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia(query).matches
    : false;
}

/** The fold's position, from the Viewport Segments API (Chromium on foldables). */
function readFold(): Layout['fold'] {
  if (!match(QUERIES.fold)) return null;
  const segments = (window as { viewport?: { segments?: DOMRect[] } }).viewport?.segments;
  if (segments && segments.length === 2) {
    const [a, b] = segments as [DOMRect, DOMRect];
    if (b.left > a.left) return { start: a.right, end: b.left };
  }
  const half = window.innerWidth / 2;
  return { start: half, end: half };
}

export function readLayout(): Layout {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return DESKTOP;
  const size: LayoutSize = match(QUERIES.expanded)
    ? 'expanded'
    : match(QUERIES.medium)
      ? 'medium'
      : 'compact';
  return { size, short: match(QUERIES.short), touch: match(QUERIES.touch), fold: readFold() };
}

let current: Layout | null = null;
const listeners = new Set<() => void>();
let detach: (() => void) | null = null;

function same(a: Layout, b: Layout) {
  return (
    a.size === b.size &&
    a.short === b.short &&
    a.touch === b.touch &&
    a.fold?.start === b.fold?.start &&
    a.fold?.end === b.fold?.end
  );
}

function refresh() {
  const next = readLayout();
  if (current && same(current, next)) return;
  current = next;
  for (const l of listeners) l();
}

function attach() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return () => {};
  const lists = Object.values(QUERIES).map((q) => window.matchMedia(q));
  for (const l of lists) l.addEventListener?.('change', refresh);
  window.addEventListener('resize', refresh);
  window.screen?.orientation?.addEventListener?.('change', refresh);
  return () => {
    for (const l of lists) l.removeEventListener?.('change', refresh);
    window.removeEventListener('resize', refresh);
    window.screen?.orientation?.removeEventListener?.('change', refresh);
  };
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!detach) detach = attach();
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && detach) {
      detach();
      detach = null;
    }
  };
}

/** The current layout, for code outside React. */
export function getLayout(): Layout {
  if (!current || listeners.size === 0) current = readLayout();
  return current;
}

/** The current layout; re-renders when the screen changes class (rotate, fold, resize). */
export function useLayout(): Layout {
  return useSyncExternalStore(subscribe, getLayout, () => DESKTOP);
}

/** True when side panes can't sit beside the main view and must open as sheets. */
export function usePanesAsSheets(): boolean {
  const l = useLayout();
  return l.size === 'compact' || (l.size === 'medium' && !l.fold && l.short);
}

function isTypingTarget(el: Element | null): boolean {
  if (!el || !(el instanceof HTMLElement)) return false;
  if (el.isContentEditable) return true;
  if (el instanceof HTMLTextAreaElement) return true;
  if (el instanceof HTMLInputElement)
    return !['checkbox', 'radio', 'button', 'submit', 'range', 'color', 'file'].includes(el.type);
  return false;
}

function subscribeFocus(listener: () => void) {
  document.addEventListener('focusin', listener);
  document.addEventListener('focusout', listener);
  return () => {
    document.removeEventListener('focusin', listener);
    document.removeEventListener('focusout', listener);
  };
}

/**
 * True while a text box or the editor has focus. On phones the on-screen keyboard is then up,
 * and the bottom tabs step aside to leave room for the text.
 */
export function useTyping(): boolean {
  return useSyncExternalStore(
    subscribeFocus,
    () => isTypingTarget(document.activeElement),
    () => false,
  );
}
