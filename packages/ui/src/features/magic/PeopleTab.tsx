import { Plus, X } from 'lucide-react';
import type { Entry, EntryTemplate, MagicSystemDetail } from '@wb/core/shared';
import { assetUrl, patch } from '@/lib/api';
import { useCodexMutation, useEntries, useTemplates } from '@/lib/queries';
import { useUi } from '@/app/store';
import { Button } from '@/components/ui/Button';
import { Portrait } from '@/components/ui/Portrait';
import { EntryPicker } from '@/components/EntryPicker';
import { toastError } from '@/components/ui/Toast';
import type { Draft } from './SystemWorkspace';

/** The codex entries that make this magic part of the world. */
export function PeopleTab({ detail, draft }: { detail: MagicSystemDetail; draft: Draft }) {
  const entries = useEntries();
  const templates = useTemplates();
  const setPractitioners = useCodexMutation(
    ({ id, practitioners }: { id: string; practitioners: string[] }) =>
      patch(`/entries/${id}`, { fieldsPatch: { practitioners } }),
  );
  const list = (key: string) =>
    Array.isArray(draft.draft.fields[key]) ? (draft.draft.fields[key] as string[]) : [];
  const common = { entries: entries.data ?? [], templates: templates.data ?? [] };

  return (
    <div className="mx-auto max-w-[56rem] px-4 sm:px-8 py-6">
      {detail.schools.map((s) => (
        <Group
          key={s.id}
          {...common}
          title={`${s.name} practitioners`}
          help="Characters who practice this school."
          ids={Array.isArray(s.fields.practitioners) ? (s.fields.practitioners as string[]) : []}
          type="character"
          onChange={(practitioners) =>
            setPractitioners.mutate({ id: s.id, practitioners }, { onError: toastError })
          }
        />
      ))}
      <Group
        {...common}
        title="Institutions"
        help="Orders, academies and guilds that teach, use or police this magic."
        ids={list('institutions')}
        onChange={(v) => draft.setField('institutions', v)}
      />
      <Group
        {...common}
        title="Notable artifacts"
        help="Objects made with or holding this magic."
        ids={list('artifacts')}
        onChange={(v) => draft.setField('artifacts', v)}
      />
    </div>
  );
}

function Group({
  title,
  help,
  ids,
  type,
  onChange,
  entries,
  templates,
}: {
  title: string;
  help: string;
  ids: string[];
  type?: string;
  onChange: (ids: string[]) => void;
  entries: Entry[];
  templates: EntryTemplate[];
}) {
  return (
    <section className="mb-8">
      <div className="mb-2 flex items-center justify-between gap-4 border-b pb-1.5 max-sm:flex-wrap max-sm:gap-y-2">
        <div>
          <h3 className="text-lg">{title}</h3>
          <p className="text-sm text-muted">{help}</p>
        </div>
        <EntryPicker
          type={type}
          multiple
          selected={ids}
          onPick={(e) =>
            onChange(ids.includes(e.id) ? ids.filter((x) => x !== e.id) : [...ids, e.id])
          }
          trigger={
            <Button variant="secondary" size="sm">
              <Plus className="size-3.5" /> Add
            </Button>
          }
        />
      </div>
      {ids.length === 0 ? (
        <p className="text-sm text-muted">None yet.</p>
      ) : (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-2">
          {ids.map((id) => (
            <Chip
              key={id}
              entry={entries.find((e) => e.id === id)}
              templates={templates}
              onRemove={() => onChange(ids.filter((x) => x !== id))}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

function Chip({
  entry,
  templates,
  onRemove,
}: {
  entry?: Entry;
  templates: EntryTemplate[];
  onRemove: () => void;
}) {
  const openEntry = useUi((s) => s.openEntry);
  if (!entry) return null;
  return (
    <li className="flex items-center gap-2 rounded-card border bg-surface py-1.5 pr-1.5 pl-2">
      <Portrait
        shape={templates.find((t) => t.type === entry.type)?.shape ?? 'circle'}
        name={entry.name}
        image={assetUrl(entry.image)}
        size="1.75rem"
      />
      <button
        type="button"
        className="min-w-0 flex-1 truncate text-left hover:text-accent"
        onClick={() => openEntry(entry.id)}
      >
        {entry.name}
      </button>
      <Button variant="quiet" size="icon-sm" aria-label={`Remove ${entry.name}`} onClick={onRemove}>
        <X className="size-3.5" />
      </Button>
    </li>
  );
}
