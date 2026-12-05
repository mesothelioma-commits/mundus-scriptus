import { forwardRef, useImperativeHandle, useState } from 'react';
import { Plus } from 'lucide-react';
import type { EntryTemplate } from '@wb/core/shared';
import { Portrait } from '@/components/ui/Portrait';
import { cn } from '@/lib/cn';
import type { MentionItem } from './extensions';

export interface MentionListHandle {
  onKeyDown: (event: KeyboardEvent) => boolean;
}

export interface MentionListProps {
  items: MentionItem[];
  command: (item: MentionItem) => void;
  templates: EntryTemplate[];
}

/** The list that appears after typing @ in the manuscript. */
export const MentionList = forwardRef<MentionListHandle, MentionListProps>(function MentionList(
  { items, command, templates },
  ref,
) {
  const [index, setIndex] = useState(0);
  const [itemsSeen, setItemsSeen] = useState(items);
  if (items !== itemsSeen) {
    setItemsSeen(items);
    setIndex(0);
  }

  useImperativeHandle(ref, () => ({
    onKeyDown: (event) => {
      if (!items.length) return false;
      if (event.key === 'ArrowDown') {
        setIndex((i) => (i + 1) % items.length);
        return true;
      }
      if (event.key === 'ArrowUp') {
        setIndex((i) => (i - 1 + items.length) % items.length);
        return true;
      }
      if (event.key === 'Enter' || event.key === 'Tab') {
        const item = items[index];
        if (item) command(item);
        return true;
      }
      return false;
    },
  }));

  const tpl = (type: string) => templates.find((t) => t.type === type);

  return (
    <div
      role="listbox"
      aria-label="Codex entries"
      className="w-[19rem] rounded-card border bg-raised p-1 shadow-pop"
    >
      {items.length === 0 && (
        <div className="px-2 py-2 text-sm text-muted">Type a name to find or create an entry.</div>
      )}
      {items.map((item, i) =>
        item.kind === 'entry' ? (
          <button
            key={item.id}
            type="button"
            role="option"
            aria-selected={i === index}
            onMouseEnter={() => setIndex(i)}
            onMouseDown={(e) => {
              e.preventDefault();
              command(item);
            }}
            className={cn(
              'flex w-full items-center gap-2.5 rounded-control px-2 py-1.5 text-left',
              i === index && 'bg-accent-soft',
            )}
          >
            <Portrait shape={tpl(item.type)?.shape ?? 'circle'} name={item.label} size="1.75rem" />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{item.label}</span>
              <span className="block truncate text-xs text-muted">
                {item.summary || tpl(item.type)?.label}
              </span>
            </span>
          </button>
        ) : (
          <button
            key="create"
            type="button"
            role="option"
            aria-selected={i === index}
            onMouseEnter={() => setIndex(i)}
            onMouseDown={(e) => {
              e.preventDefault();
              command(item);
            }}
            className={cn(
              'flex w-full items-center gap-2 rounded-control px-2 py-2 text-left text-accent',
              i === index && 'bg-accent-soft',
            )}
          >
            <Plus className="size-4" /> Create “{item.label}”
          </button>
        ),
      )}
    </div>
  );
});
