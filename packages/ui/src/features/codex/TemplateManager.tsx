import { useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowUp, Plus, Trash2 } from 'lucide-react';
import type { EntryShape, EntryTemplate, FieldDef, FieldKind } from '@wb/core/shared';
import { codexApi, useCodexMutation, useEntries, useTemplates } from '@/lib/queries';
import { cn } from '@/lib/cn';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/Dialog';
import { FieldRow, Input, Select } from '@/components/ui/Field';
import { Portrait } from '@/components/ui/Portrait';
import { toast, toastError } from '@/components/ui/Toast';
import { keyFromLabel, slugFromLabel } from './naming';

const KINDS: { value: FieldKind; label: string }[] = [
  { value: 'text', label: 'Short text' },
  { value: 'longtext', label: 'Long text' },
  { value: 'number', label: 'Number' },
  { value: 'select', label: 'Choice' },
  { value: 'list', label: 'List of words' },
  { value: 'entry', label: 'Link to an entry' },
  { value: 'entries', label: 'Links to entries' },
];

const SHAPES: { value: EntryShape; label: string }[] = [
  { value: 'circle', label: 'Circle' },
  { value: 'square', label: 'Square' },
  { value: 'diamond', label: 'Diamond' },
  { value: 'hexagon', label: 'Hexagon' },
  { value: 'shield', label: 'Shield' },
  { value: 'star', label: 'Star' },
];

export function TemplateManager({ onDone }: { onDone: () => void }) {
  const templates = useTemplates();
  const [selected, setSelected] = useState<string | null>(null);
  const create = useCodexMutation(codexApi.createTemplate);
  const current = templates.data?.find((t) => t.type === selected) ?? templates.data?.[0];

  const addType = () => {
    const taken = templates.data?.map((t) => t.type) ?? [];
    let type = 'new-type';
    for (let n = 2; taken.includes(type); n++) type = `new-type-${n}`;
    create.mutate(
      {
        type,
        label: 'New type',
        plural: 'New types',
        shape: 'square',
        nestable: false,
        fields: [],
      },
      { onSuccess: (t) => setSelected(t.type), onError: toastError },
    );
  };

  return (
    <div className="px-4 sm:px-8 py-6">
      <Button variant="quiet" size="sm" onClick={onDone}>
        <ArrowLeft className="size-4" /> Back to entries
      </Button>
      <h1 className="mt-2 text-2xl sm:text-display">Entry types and fields</h1>
      <p className="mt-1 max-w-[40rem] text-muted">
        Each type has its own fields. Change them to fit your world: add a “Patron deity” to
        settlements, or a whole new type for spaceships or spells.
      </p>
      <div className="mt-6 flex gap-6">
        <ul className="w-[14rem] shrink-0 space-y-0.5">
          {templates.data?.map((t) => (
            <li key={t.type}>
              <button
                type="button"
                onClick={() => setSelected(t.type)}
                aria-current={current?.type === t.type ? 'true' : undefined}
                className={cn(
                  'flex h-9 w-full items-center gap-2 rounded-control px-2 text-left',
                  current?.type === t.type ? 'bg-accent-soft font-medium' : 'hover:bg-surface',
                )}
              >
                <Portrait shape={t.shape} name={t.label} size="1.5rem" />
                {t.label}
              </button>
            </li>
          ))}
          <li className="pt-2">
            <Button variant="secondary" size="sm" onClick={addType}>
              <Plus className="size-3.5" /> New type
            </Button>
          </li>
        </ul>
        {current && (
          <TemplateEditor key={current.type} template={current} onRenamed={setSelected} />
        )}
      </div>
    </div>
  );
}

function TemplateEditor({
  template,
  onRenamed,
}: {
  template: EntryTemplate;
  onRenamed: (type: string) => void;
}) {
  const templates = useTemplates();
  const entries = useEntries(template.type);
  const [draft, setDraft] = useState(template);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const save = useCodexMutation(codexApi.updateTemplate);
  const remove = useCodexMutation(codexApi.deleteTemplate);
  const dirty = JSON.stringify(draft) !== JSON.stringify(template);
  const inUse = entries.data?.length ?? 0;

  const setField = (i: number, f: Partial<FieldDef>) =>
    setDraft((d) => ({ ...d, fields: d.fields.map((x, j) => (j === i ? { ...x, ...f } : x)) }));
  const move = (i: number, delta: number) =>
    setDraft((d) => {
      const fields = [...d.fields];
      const j = i + delta;
      if (j < 0 || j >= fields.length) return d;
      [fields[i], fields[j]] = [fields[j]!, fields[i]!];
      return { ...d, fields };
    });
  const addField = () =>
    setDraft((d) => {
      const key = keyFromLabel(
        'New field',
        d.fields.map((f) => f.key),
      );
      return { ...d, fields: [...d.fields, { key, label: 'New field', kind: 'text' }] };
    });

  const submit = () =>
    save.mutate(
      {
        original: template.type,
        type: draft.type,
        label: draft.label,
        plural: draft.plural,
        shape: draft.shape,
        nestable: draft.nestable,
        fields: draft.fields,
      },
      {
        onSuccess: (t) => {
          toast(`Saved ${t.label}`);
          onRenamed(t.type);
        },
        onError: toastError,
      },
    );

  return (
    <section
      className="min-w-0 flex-1 rounded-panel border bg-surface p-6"
      aria-label={`Edit ${template.label}`}
    >
      <div className="grid grid-cols-3 gap-4">
        <FieldRow label="Name">
          {(id) => (
            <Input
              id={id}
              value={draft.label}
              onChange={(e) => setDraft({ ...draft, label: e.target.value })}
            />
          )}
        </FieldRow>
        <FieldRow label="Plural">
          {(id) => (
            <Input
              id={id}
              value={draft.plural}
              onChange={(e) => setDraft({ ...draft, plural: e.target.value })}
            />
          )}
        </FieldRow>
        <FieldRow label="Internal name" help="Lowercase, used in exports.">
          {(id) => (
            <Input
              id={id}
              value={draft.type}
              onChange={(e) => setDraft({ ...draft, type: slugFromLabel(e.target.value) })}
            />
          )}
        </FieldRow>
      </div>

      <fieldset className="mt-5">
        <legend className="mb-2 text-sm font-medium">Picture shape</legend>
        <div className="flex gap-2">
          {SHAPES.map((s) => (
            <label
              key={s.value}
              className={cn(
                'flex cursor-pointer flex-col items-center gap-1.5 rounded-card border px-3 py-2 text-xs',
                draft.shape === s.value
                  ? 'border-accent bg-accent-soft'
                  : 'hover:border-line-strong',
              )}
            >
              <input
                type="radio"
                name="shape"
                className="sr-only"
                checked={draft.shape === s.value}
                onChange={() => setDraft({ ...draft, shape: s.value })}
              />
              <Portrait shape={s.value} name={draft.label} size="2rem" />
              {s.label}
            </label>
          ))}
        </div>
      </fieldset>

      <label className="mt-4 flex items-center gap-2">
        <input
          type="checkbox"
          checked={draft.nestable}
          onChange={(e) => setDraft({ ...draft, nestable: e.target.checked })}
        />
        Entries can be placed inside other entries (a city inside a region, a guild inside a
        kingdom)
      </label>

      <h3 className="mt-8 mb-2 border-b pb-1.5 text-lg">Fields</h3>
      <p className="mb-3 text-sm text-muted">
        Every entry also has a name, summary, other names, tags and relationships.
      </p>
      <ul className="space-y-2">
        {draft.fields.map((f, i) => (
          <li
            key={i}
            className="grid grid-cols-[1fr_11rem_1fr_auto] items-start gap-2 rounded-card border bg-bg p-2"
          >
            <Input
              aria-label="Field label"
              value={f.label}
              onChange={(e) => {
                const label = e.target.value;
                const isNew = !template.fields.some((x) => x.key === f.key);
                setField(
                  i,
                  isNew
                    ? {
                        label,
                        key: keyFromLabel(
                          label,
                          draft.fields.filter((_, j) => j !== i).map((x) => x.key),
                        ),
                      }
                    : { label },
                );
              }}
            />
            <Select
              aria-label="Field kind"
              value={f.kind}
              onChange={(e) => setField(i, { kind: e.target.value as FieldKind })}
            >
              {KINDS.map((k) => (
                <option key={k.value} value={k.value}>
                  {k.label}
                </option>
              ))}
            </Select>
            {f.kind === 'select' ? (
              <Input
                aria-label="Choices"
                placeholder="Choices, separated by commas"
                defaultValue={f.options?.join(', ') ?? ''}
                onBlur={(e) =>
                  setField(i, {
                    options: e.target.value
                      .split(',')
                      .map((o) => o.trim())
                      .filter(Boolean),
                  })
                }
              />
            ) : f.kind === 'entry' || f.kind === 'entries' ? (
              <Select
                aria-label="Limit to type"
                value={f.entryType ?? ''}
                onChange={(e) => setField(i, { entryType: e.target.value || undefined })}
              >
                <option value="">Any type</option>
                {templates.data?.map((t) => (
                  <option key={t.type} value={t.type}>
                    {t.plural}
                  </option>
                ))}
              </Select>
            ) : (
              <span />
            )}
            <div className="flex">
              <Button
                variant="quiet"
                size="icon"
                aria-label={`Move ${f.label} up`}
                disabled={i === 0}
                onClick={() => move(i, -1)}
              >
                <ArrowUp className="size-4" />
              </Button>
              <Button
                variant="quiet"
                size="icon"
                aria-label={`Move ${f.label} down`}
                disabled={i === draft.fields.length - 1}
                onClick={() => move(i, 1)}
              >
                <ArrowDown className="size-4" />
              </Button>
              <Button
                variant="quiet"
                size="icon"
                aria-label={`Remove ${f.label}`}
                onClick={() =>
                  setDraft((d) => ({ ...d, fields: d.fields.filter((_, j) => j !== i) }))
                }
              >
                <Trash2 className="size-4" />
              </Button>
            </div>
          </li>
        ))}
      </ul>
      <Button variant="secondary" size="sm" className="mt-3" onClick={addField}>
        <Plus className="size-3.5" /> Add field
      </Button>
      <p className="mt-2 text-xs text-muted">
        Removing a field hides it; values already entered are kept and come back if you add the
        field again.
      </p>

      <div className="mt-8 flex items-center gap-2 border-t pt-4">
        <Button
          variant="danger"
          size="sm"
          onClick={() => setConfirmDelete(true)}
          disabled={inUse > 0}
          title={inUse > 0 ? 'Delete or move its entries first' : undefined}
        >
          Delete type
        </Button>
        {inUse > 0 && <span className="text-xs text-muted">{inUse} entries use this type.</span>}
        <div className="ml-auto flex gap-2">
          <Button variant="quiet" disabled={!dirty} onClick={() => setDraft(template)}>
            Discard changes
          </Button>
          <Button
            disabled={!dirty || !draft.label.trim() || !draft.plural.trim() || save.isPending}
            onClick={submit}
          >
            Save type
          </Button>
        </div>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={`Delete ${template.label}?`}
        description="The type and its field setup are removed."
        confirmLabel="Delete type"
        onConfirm={() =>
          remove.mutate(template.type, {
            onSuccess: () => setConfirmDelete(false),
            onError: toastError,
          })
        }
      />
    </section>
  );
}
