import { useEffect, useRef } from 'react';
import { getLayout } from './layout';

/**
 * The phone's Back button (or gesture) closes what is open on top — a sheet, a drawer, an entry
 * opened from a list — before it leaves the app.
 *
 * Open things register a handler while they are open. The first one adds a single extra history
 * entry (the "sentinel"); Back removes it, the newest handler runs, and the sentinel is put back
 * while anything is still open. Only one extra entry ever exists, so closing a sheet with its own
 * button never leaves a trail of dead Back presses (at most one, harmless).
 *
 * On the desktop layout nothing registers: windows there have no Back button to honour.
 */
const stack: { id: number; onBack: () => void }[] = [];
let nextId = 1;
let listening = false;

const hasSentinel = () =>
  typeof window !== 'undefined' &&
  (window.history.state as { wbBack?: boolean } | null)?.wbBack === true;

function pushSentinel() {
  if (!hasSentinel()) window.history.pushState({ wbBack: true }, '');
}

function onPopState() {
  // Leaving the sentinel: whatever was opened last closes.
  if (hasSentinel()) return;
  const top = stack.pop();
  if (!top) return;
  top.onBack();
  if (stack.length > 0) pushSentinel();
}

function listen() {
  if (listening || typeof window === 'undefined') return;
  listening = true;
  window.addEventListener('popstate', onPopState);
}

/** Whether Back should close things here (phones, foldables, tablets and touch screens). */
export function backClosesPanes(): boolean {
  const l = getLayout();
  return l.size !== 'expanded' || l.touch;
}

/**
 * While `active`, Back calls `onBack` (which should close the thing) instead of leaving the page.
 * Things opened later close first.
 */
export function useBackHandler(active: boolean, onBack: () => void) {
  const latest = useRef(onBack);
  useEffect(() => {
    latest.current = onBack;
  });
  useEffect(() => {
    if (!active || !backClosesPanes()) return;
    listen();
    const id = nextId++;
    stack.push({ id, onBack: () => latest.current() });
    pushSentinel();
    return () => {
      const i = stack.findIndex((h) => h.id === id);
      if (i >= 0) stack.splice(i, 1);
    };
  }, [active]);
}

/** For tests. */
export function backStackSize() {
  return stack.length;
}
