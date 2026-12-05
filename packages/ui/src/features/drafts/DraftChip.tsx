import { useState } from 'react';
import { Copy, History, Star } from 'lucide-react';
import { currentDraftNumber, type BinderBook, type DraftKind } from '@wb/core/shared';
import { useDrafts } from '@/lib/queries';
import { cn } from '@/lib/cn';
import { Menu, MenuItem, MenuSeparator } from '@/components/ui/Menu';

/**
 * The book's draft number, beside its title in the binder. One small chip is the only place
 * drafts show while writing; everything else lives behind its menu.
 */
export function DraftChip({
  book,
  onNew,
  onBrowse,
}: {
  book: BinderBook;
  onNew: (kind: DraftKind) => void;
  onBrowse: () => void;
}) {
  const drafts = useDrafts(book.id).data ?? [];
  const [open, setOpen] = useState(false);
  const n = currentDraftNumber(drafts);
  const hasFinal = drafts.some((d) => d.kind === 'final');
  return (
    <Menu
      align="end"
      onOpenChange={setOpen}
      trigger={
        <button
          type="button"
          aria-label={`Drafts of ${book.title}: writing draft ${n}`}
          title="Drafts and versions"
          className={cn(
            'flex h-5 shrink-0 items-center gap-1 rounded-control border px-1.5 font-ui text-xs text-muted hover:border-line-strong hover:text-ink',
            open && 'border-line-strong text-ink',
          )}
        >
          Draft {n}
          {hasFinal && <Star aria-label="has a final version" className="size-3 fill-current" />}
        </button>
      }
    >
      <MenuItem icon={<Copy className="size-4" />} onSelect={() => onNew('draft')}>
        Start a new draft…
      </MenuItem>
      <MenuItem icon={<Star className="size-4" />} onSelect={() => onNew('final')}>
        Save as final version…
      </MenuItem>
      <MenuSeparator />
      <MenuItem icon={<History className="size-4" />} disabled={!drafts.length} onSelect={onBrowse}>
        {drafts.length ? `Browse saved drafts (${drafts.length})…` : 'No saved drafts yet'}
      </MenuItem>
    </Menu>
  );
}
