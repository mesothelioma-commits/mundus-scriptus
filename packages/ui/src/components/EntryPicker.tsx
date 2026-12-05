import { useMemo, useState, type ReactNode } from 'react';
import { Check, Plus } from 'lucide-react';
import type { Entry } from '@wb/core/shared';
import { useEntries, useHiddenTypes, useTemplates } from '@/lib/queries';
import { Popover } from '@/components/ui/Menu';
import { Portrait } from '@/components/ui/Portrait';
import { assetUrl } from '@/lib/api';

export interface EntryListProps {
  type?: string;
  selected?: string[];
  exclude?: string[];
  onPick: (entry: Entry) => void;
  /** Offer to create a new entry with the typed name. */
  onCreate?: (name: string) => void;
  initialQuery?: string;
}

/** Search-as-you-type list of entries, optionally limited to one type. */
export function EntryList({
  type,
  selected = [],
  exclude = [],
  onPick,
  onCreate,
  initialQuery = '',
}: EntryListProps) {
  const [q, setQ] = useState(initialQuery);
  const entries = useEntries(type);
  const templates = useTemplates();
  const hidden = useHiddenTypes();
  const shapeOf = (t: string) => templates.data?.find((x) => x.type === t)?.shape ?? 'circle';
  const labelOf = (t: string) => templates.data?.find((x) => x.type === t)?.label ?? t;

  const results = useMemo(() => {
    const needle = q.trim().toLocaleLowerCase();
    return (
      (entries.data ?? [])
        // A picker for one type always offers it; open pickers leave out switched-off tools.
        .filter((e) => !exclude.includes(e.id) && (type || !hidden.has(e.type)))
        .filter(
          (e) =>
            !needle ||
            e.name.toLocaleLowerCase().includes(needle) ||
            e.aliases.some((a) => a.toLocaleLowerCase().includes(needle)),
        )
        .slice(0, 50)
    );
  }, [entries.data, q, exclude, type, hidden]);

  const exact = results.some((e) => e.name.toLocaleLowerCase() === q.trim().toLocaleLowerCase());

  return (
    <div>
      <input
        autoFocus
        aria-label="Search entries"
        placeholder={type ? `Find a ${labelOf(type).toLocaleLowerCase()}` : 'Find an entry'}
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && results[0]) {
            e.preventDefault();
            onPick(results[0]);
          }
        }}
        className="field mb-1 h-8"
      />
      <ul role="listbox" aria-label="Entries" className="max-h-[18rem] overflow-y-auto">
        {results.map((e) => (
          <li key={e.id}>
            <button
              type="button"
              role="option"
              aria-selected={selected.includes(e.id)}
              onClick={() => onPick(e)}
              className="flex w-full items-center gap-2.5 rounded-control px-2 py-1.5 text-left hover:bg-accent-soft"
            >
              <Portrait
                shape={shapeOf(e.type)}
                name={e.name}
                image={assetUrl(e.image)}
                size="1.75rem"
              />
              <span className="min-w-0 flex-1">
                <span className="block truncate">{e.name}</span>
                {!type && <span className="block text-xs text-muted">{labelOf(e.type)}</span>}
              </span>
              {selected.includes(e.id) && <Check className="size-4 text-accent" />}
            </button>
          </li>
        ))}
        {results.length === 0 && !onCreate && (
          <li className="px-2 py-3 text-sm text-muted">No matching entries.</li>
        )}
        {onCreate && q.trim() && !exact && (
          <li>
            <button
              type="button"
              onClick={() => onCreate(q.trim())}
              className="flex w-full items-center gap-2 rounded-control px-2 py-2 text-left text-accent hover:bg-accent-soft"
            >
              <Plus className="size-4" /> Create “{q.trim()}”
            </button>
          </li>
        )}
      </ul>
    </div>
  );
}

/** EntryList in a popover, opened by `trigger`. */
export function EntryPicker({
  trigger,
  multiple,
  onPick,
  onCreate,
  ...rest
}: EntryListProps & { trigger: ReactNode; multiple?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen} trigger={trigger} className="w-[20rem] p-1">
      {open && (
        <EntryList
          {...rest}
          onPick={(e) => {
            onPick(e);
            if (!multiple) setOpen(false);
          }}
          onCreate={
            onCreate &&
            ((name) => {
              onCreate(name);
              setOpen(false);
            })
          }
        />
      )}
    </Popover>
  );
}
