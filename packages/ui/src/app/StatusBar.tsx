import type { ReactNode } from 'react';
import { create } from 'zustand';

/** Areas publish their status items (word counts, save state) here. */
interface StatusState {
  items: ReactNode;
  setItems: (items: ReactNode) => void;
}
export const useStatus = create<StatusState>((set) => ({
  items: null,
  setItems: (items) => set({ items }),
}));

export function StatusBar({ right }: { right?: ReactNode }) {
  const items = useStatus((s) => s.items);
  return (
    <footer
      data-testid="status-bar"
      className="flex h-[var(--wb-statusbar-height)] shrink-0 items-center gap-6 border-t bg-panel px-4 text-xs text-muted"
    >
      {items}
      <div className="ml-auto flex items-center gap-6">{right}</div>
    </footer>
  );
}
