import { Plus, X } from 'lucide-react';
import { useEntries } from '@/lib/queries';
import { EntryPicker } from '@/components/EntryPicker';

const chip =
  'inline-flex h-7 items-center gap-1 rounded-control border bg-surface px-2 text-sm text-ink';
const addButton =
  'inline-flex h-7 items-center gap-1 rounded-control border border-dashed px-2 text-sm text-muted hover:border-line-strong hover:text-ink';

/** One codex entry (or none), chosen from the codex. */
export function EntrySlot({
  label,
  value,
  type,
  onChange,
}: {
  label: string;
  value: string | null;
  type?: string;
  onChange: (id: string | null) => void;
}) {
  const entries = useEntries().data ?? [];
  const entry = value ? entries.find((e) => e.id === value) : undefined;
  return entry ? (
    <span className={chip}>
      {entry.name}
      <button
        type="button"
        aria-label={`Remove ${entry.name} as ${label}`}
        className="text-muted hover:text-ink"
        onClick={() => onChange(null)}
      >
        <X className="size-3.5" />
      </button>
    </span>
  ) : (
    <EntryPicker
      type={type}
      onPick={(e) => onChange(e.id)}
      trigger={
        <button type="button" className={addButton} aria-label={`Choose ${label}`}>
          <Plus className="size-3.5" /> Choose
        </button>
      }
    />
  );
}

/** Several codex entries. */
export function EntryChips({
  label,
  value,
  type,
  onChange,
}: {
  label: string;
  value: string[];
  type?: string;
  onChange: (ids: string[]) => void;
}) {
  const entries = useEntries().data ?? [];
  return (
    <div className="flex flex-wrap gap-1.5">
      {value.map((id) => {
        const e = entries.find((x) => x.id === id);
        if (!e) return null;
        return (
          <span key={id} className={chip}>
            {e.name}
            <button
              type="button"
              aria-label={`Remove ${e.name}`}
              className="text-muted hover:text-ink"
              onClick={() => onChange(value.filter((v) => v !== id))}
            >
              <X className="size-3.5" />
            </button>
          </span>
        );
      })}
      <EntryPicker
        type={type}
        multiple
        selected={value}
        onPick={(e) =>
          onChange(value.includes(e.id) ? value.filter((v) => v !== e.id) : [...value, e.id])
        }
        trigger={
          <button type="button" className={addButton} aria-label={`Add to ${label}`}>
            <Plus className="size-3.5" /> Add
          </button>
        }
      />
    </div>
  );
}
