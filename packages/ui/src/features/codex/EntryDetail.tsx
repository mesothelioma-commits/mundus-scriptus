import { useRef, useState, type ReactNode } from 'react';
import { ImagePlus, Link2, MoreHorizontal, Plus, Trash2, X } from 'lucide-react';
import {
  isHiddenField,
  type Entry,
  type EntryTemplate,
  type FieldDef,
  type ToolId,
} from '@wb/core/shared';
import { assetUrl, uploadImage } from '@/lib/api';
import {
  codexApi,
  useCodexMutation,
  useEntries,
  useEntry,
  useTemplates,
  useToolsOff,
  type EntryDetail as Detail,
} from '@/lib/queries';
import { useUi } from '@/app/store';
import { cn } from '@/lib/cn';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/Dialog';
import { FieldRow, Input, Select, Textarea } from '@/components/ui/Field';
import { Menu, MenuItem, MenuSeparator } from '@/components/ui/Menu';
import { Portrait } from '@/components/ui/Portrait';
import { toastError } from '@/components/ui/Toast';
import { EntryPicker } from '@/components/EntryPicker';
import { TagInput } from '@/components/TagInput';
import { useEntryDraft } from './useEntryDraft';
import { EntryTimeline } from '@/features/timeline/EventLinks';
import { EntryGovernance } from '@/features/government/EntryGovernance';
import { EntryFactions } from '@/features/factions/EntryFactions';
import { EntryFamily } from '@/features/family/EntryFamily';
import { useManuscriptLabels } from '@/features/manuscript/labels';
import { EntryTechnology } from '@/features/technology/EntryTechnology';
import { EntryInterview } from '@/features/brainstorm/character/EntryInterview';

/**
 * A codex entry: everything about it, editable in place. Used full-size in the codex and
 * compact in the reference panel beside the manuscript.
 */
export function EntryDetail({
  id,
  compact,
  onDeleted,
}: {
  id: string;
  compact?: boolean;
  onDeleted?: () => void;
}) {
  const detail = useEntry(id);
  const templates = useTemplates();
  if (detail.isPending || templates.isPending) return <div aria-busy="true" className="p-6" />;
  if (detail.isError) return <div className="p-6 text-danger">{detail.error.message}</div>;
  const template = templates.data?.find((t) => t.type === detail.data.entry.type);
  if (!template) return <div className="p-6 text-muted">This entry's type no longer exists.</div>;
  return (
    <LoadedEntry
      key={id}
      detail={detail.data}
      template={template}
      compact={compact}
      onDeleted={onDeleted}
    />
  );
}

function LoadedEntry({
  detail,
  template,
  compact,
  onDeleted,
}: {
  detail: Detail;
  template: EntryTemplate;
  compact?: boolean;
  onDeleted?: () => void;
}) {
  const { draft, update, setField, saving } = useEntryDraft(detail.entry);
  const all = useEntries();
  const { openEntry, showInPanel, openScene, openMap, openBrainstorm } = useUi();
  const labels = useManuscriptLabels();
  const toolsOff = useToolsOff();
  const off = (t: ToolId) => toolsOff.disabled.includes(t);
  // Fields that belong to a switched-off tool (a fantasy character's magic) stay out of the way.
  const fields = template.fields.filter((f) => !isHiddenField(toolsOff, template.type, f.key));
  const [confirmDelete, setConfirmDelete] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const remove = useCodexMutation(codexApi.deleteEntry);
  const nameOf = (id: string) => all.data?.find((e) => e.id === id)?.name ?? 'Unknown entry';
  const parent = draft.parentId ? all.data?.find((e) => e.id === draft.parentId) : null;
  const open = (id: string) => (compact ? showInPanel(id) : openEntry(id));

  const [dragging, setDragging] = useState(false);

  const onImage = async (file: File) => {
    try {
      update({ image: await uploadImage(file, 1600) }, { immediate: true });
    } catch (e) {
      toastError(e);
    }
  };
  const onDragOver = (e: React.DragEvent) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    setDragging(true);
  };
  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const f = e.dataTransfer.files[0];
    if (f) void onImage(f);
  };

  return (
    <article
      className={cn(
        'mx-auto w-full',
        compact ? 'px-4 py-4' : 'max-w-[52rem] px-4 sm:px-10 py-5 sm:py-8',
      )}
      aria-label={draft.name}
    >
      {draft.image && (
        <figure
          className={cn(
            'group relative mb-5 overflow-hidden rounded-card border bg-panel',
            dragging && 'outline-2 outline-accent',
          )}
          onDragOver={onDragOver}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
        >
          <img
            src={assetUrl(draft.image) ?? ''}
            alt={`Picture of ${draft.name}`}
            className={cn('w-full object-cover', compact ? 'max-h-[11rem]' : 'max-h-[20rem]')}
          />
          <figcaption className="absolute right-2 bottom-2 flex gap-1.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
            <Button size="sm" variant="secondary" onClick={() => fileInput.current?.click()}>
              <ImagePlus className="size-3.5" /> Change picture
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => update({ image: null }, { immediate: true })}
            >
              Remove
            </Button>
          </figcaption>
        </figure>
      )}
      <header
        className={cn(
          'flex items-start gap-4 rounded-card',
          dragging && !draft.image && 'outline-2 outline-offset-4 outline-accent',
        )}
        onDragOver={onDragOver}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
      >
        {!draft.image && (
          <button
            type="button"
            onClick={() => fileInput.current?.click()}
            aria-label="Add picture"
            title="Add a picture (or drop an image here)"
            className="group relative shrink-0"
          >
            <Portrait
              shape={template.shape}
              name={draft.name || '?'}
              size={compact ? '3.5rem' : '6rem'}
            />
            <span className="absolute -right-1 -bottom-1 flex size-7 items-center justify-center rounded-full border bg-raised text-muted shadow-pop group-hover:text-accent">
              <ImagePlus className="size-3.5" />
            </span>
          </button>
        )}
        <div className="contents">
          <input
            ref={fileInput}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void onImage(f);
              e.target.value = '';
            }}
          />
        </div>
        <div className="min-w-0 flex-1">
          <input
            aria-label="Name"
            value={draft.name}
            onChange={(e) => update({ name: e.target.value })}
            className={cn(
              'w-full bg-transparent font-heading font-medium outline-none',
              compact ? 'text-xl' : 'text-2xl sm:text-display',
            )}
          />
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
            <span>{template.label}</span>
            {parent && (
              <button type="button" className="hover:text-accent" onClick={() => open(parent.id)}>
                {template.type === 'office' ? 'reports to' : 'part of'} {parent.name}
              </button>
            )}
            <span aria-live="polite" className="text-xs">
              {saving ? 'Saving…' : ''}
            </span>
          </div>
        </div>
        <Menu
          align="end"
          trigger={
            <Button variant="quiet" size="icon" aria-label="Entry options">
              <MoreHorizontal className="size-4" />
            </Button>
          }
        >
          {compact && <MenuItem onSelect={() => openEntry(draft.id)}>Open in codex</MenuItem>}
          {draft.type === 'character' && !off('brainstorm') && (
            <MenuItem onSelect={() => openBrainstorm('characters', { characterId: draft.id })}>
              Open in Character workshop
            </MenuItem>
          )}
          {draft.image && (
            <MenuItem onSelect={() => update({ image: null }, { immediate: true })}>
              Remove picture
            </MenuItem>
          )}
          <MenuSeparator />
          <MenuItem
            danger
            icon={<Trash2 className="size-4" />}
            onSelect={() => setConfirmDelete(true)}
          >
            Delete entry
          </MenuItem>
        </Menu>
      </header>

      <div className={cn('mt-6 grid gap-5', !compact && 'grid-cols-2')}>
        <FieldRow
          label="Summary"
          help="One or two lines. Shown on hover cards."
          className={cn(!compact && 'col-span-2')}
        >
          {(id) => (
            <Textarea
              id={id}
              value={draft.summary}
              onChange={(e) => update({ summary: e.target.value })}
            />
          )}
        </FieldRow>
        <FieldRow label="Also known as" help="Other names the editor should recognize.">
          {(id) => (
            <TagInput
              id={id}
              value={draft.aliases}
              onChange={(aliases) => update({ aliases })}
              placeholder="Add a name"
            />
          )}
        </FieldRow>
        <FieldRow label="Tags">
          {(id) => (
            <TagInput
              id={id}
              value={draft.tags}
              onChange={(tags) => update({ tags })}
              placeholder="Add a tag"
            />
          )}
        </FieldRow>
        {template.nestable && (
          <FieldRow
            label="Part of"
            help="Places inside regions, guilds inside kingdoms, spells inside schools."
          >
            {(id) => (
              <div className="flex gap-2">
                <EntryPicker
                  exclude={[draft.id]}
                  selected={draft.parentId ? [draft.parentId] : []}
                  onPick={(e) => update({ parentId: e.id }, { immediate: true })}
                  trigger={
                    <button id={id} type="button" className="field flex items-center text-left">
                      {parent ? (
                        parent.name
                      ) : (
                        <span className="text-muted">Nothing (top level)</span>
                      )}
                    </button>
                  }
                />
                {parent && (
                  <Button
                    variant="quiet"
                    size="icon"
                    aria-label="Remove from parent"
                    onClick={() => update({ parentId: null }, { immediate: true })}
                  >
                    <X className="size-4" />
                  </Button>
                )}
              </div>
            )}
          </FieldRow>
        )}
      </div>

      {fields.length > 0 && (
        <Section title="Details">
          <div className={cn('grid gap-5', !compact && 'grid-cols-2')}>
            {fields.map((f) => (
              <FieldEditor
                key={f.key}
                def={f}
                value={draft.fields[f.key]}
                onChange={(v) => setField(f.key, v)}
                nameOf={nameOf}
                onOpen={open}
                selfId={draft.id}
                wide={
                  !compact && (f.kind === 'longtext' || f.kind === 'entries' || f.kind === 'list')
                }
              />
            ))}
          </div>
        </Section>
      )}

      <Relations detail={detail} nameOf={nameOf} onOpen={open} />

      {detail.children.length > 0 && (
        <Section title="Contains">
          <ul className="flex flex-wrap gap-2">
            {detail.children.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => open(c.id)}
                  className="rounded-control border px-2.5 py-1 hover:border-accent hover:text-accent"
                >
                  {c.name}
                </button>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {!off('timeline') && <EntryTimeline entry={draft} Section={Section} />}
      {!off('government') && <EntryGovernance entry={draft} Section={Section} />}
      {!off('technology') && <EntryTechnology entry={draft} Section={Section} />}
      {!off('factions') && <EntryFactions entry={draft} Section={Section} />}
      {!off('family') && <EntryFamily entry={draft} Section={Section} />}

      {detail.maps.length > 0 && (
        <Section title="On maps">
          <ul className="flex flex-wrap gap-2">
            {detail.maps.map((m) => (
              <li key={m.pinId}>
                <button
                  type="button"
                  onClick={() => openMap(m.mapId)}
                  className="rounded-control border px-2.5 py-1 hover:border-accent hover:text-accent"
                >
                  {m.mapName}
                </button>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {draft.type === 'character' && !off('brainstorm') && (
        <EntryInterview entryId={draft.id} name={draft.name} />
      )}

      <Section title="Appears in">
        {detail.appearances.length === 0 ? (
          <p className="text-sm text-muted">
            Not mentioned in any scene yet. Mention it with @ while writing.
          </p>
        ) : (
          <ul className="divide-y rounded-card border">
            {detail.appearances.map((a) => (
              <li key={a.sceneId}>
                <button
                  type="button"
                  onClick={() => openScene(a.sceneId)}
                  className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-bg"
                >
                  <span className="min-w-0 flex-1 truncate">
                    {labels.scene.get(a.sceneId) ?? a.sceneTitle}
                    <span className="text-muted">
                      {' '}
                      in {labels.sceneWhere.get(a.sceneId) ?? `${a.chapterTitle}, ${a.bookTitle}`}
                    </span>
                  </span>
                  <span className="text-xs text-muted">
                    {a.count === 1 ? '1 mention' : `${a.count} mentions`}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={`Delete ${draft.name}?`}
        description="Links to it in your manuscript will show as plain text. This can't be undone."
        confirmLabel="Delete entry"
        pending={remove.isPending}
        onConfirm={() =>
          remove.mutate(draft.id, {
            onSuccess: () => {
              setConfirmDelete(false);
              onDeleted?.();
            },
            onError: toastError,
          })
        }
      />
    </article>
  );
}

function Section({
  title,
  children,
  action,
}: {
  title: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <section className="mt-8">
      <div className="mb-3 flex items-center justify-between border-b pb-1.5 max-sm:flex-wrap max-sm:gap-y-2">
        <h3 className="text-lg">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

function FieldEditor({
  def,
  value,
  onChange,
  nameOf,
  onOpen,
  selfId,
  wide,
}: {
  def: FieldDef;
  value: unknown;
  onChange: (v: unknown) => void;
  nameOf: (id: string) => string;
  onOpen: (id: string) => void;
  selfId: string;
  wide: boolean;
}) {
  const str = typeof value === 'string' || typeof value === 'number' ? String(value) : '';
  const list = Array.isArray(value) ? (value as string[]) : [];
  return (
    <FieldRow label={def.label} help={def.help} className={cn(wide && 'col-span-2')}>
      {(id) => {
        switch (def.kind) {
          case 'longtext':
            return <Textarea id={id} value={str} onChange={(e) => onChange(e.target.value)} />;
          case 'number':
            return (
              <Input
                id={id}
                type="number"
                value={str}
                onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))}
              />
            );
          case 'select':
            return (
              <Select id={id} value={str} onChange={(e) => onChange(e.target.value || null)}>
                <option value="">Not set</option>
                {def.options?.map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </Select>
            );
          case 'list':
            return <TagInput id={id} value={list} onChange={onChange} placeholder="Add an item" />;
          case 'entry':
            return (
              <div className="flex gap-2">
                <EntryPicker
                  type={def.entryType}
                  exclude={[selfId]}
                  selected={str ? [str] : []}
                  onPick={(e) => onChange(e.id)}
                  trigger={
                    <button id={id} type="button" className="field flex items-center text-left">
                      {str ? nameOf(str) : <span className="text-muted">Choose…</span>}
                    </button>
                  }
                />
                {str && (
                  <>
                    <Button
                      variant="quiet"
                      size="icon"
                      aria-label={`Open ${nameOf(str)}`}
                      onClick={() => onOpen(str)}
                    >
                      <Link2 className="size-4" />
                    </Button>
                    <Button
                      variant="quiet"
                      size="icon"
                      aria-label={`Clear ${def.label}`}
                      onClick={() => onChange(null)}
                    >
                      <X className="size-4" />
                    </Button>
                  </>
                )}
              </div>
            );
          case 'entries':
            return (
              <div id={id} className="flex flex-wrap items-center gap-1.5">
                {list.map((eid) => (
                  <span
                    key={eid}
                    className="inline-flex h-7 items-center gap-1 rounded-control border pr-1 pl-2 text-sm"
                  >
                    <button type="button" className="hover:text-accent" onClick={() => onOpen(eid)}>
                      {nameOf(eid)}
                    </button>
                    <button
                      type="button"
                      aria-label={`Remove ${nameOf(eid)}`}
                      className="text-muted hover:text-ink"
                      onClick={() => onChange(list.filter((x) => x !== eid))}
                    >
                      <X className="size-3.5" />
                    </button>
                  </span>
                ))}
                <EntryPicker
                  type={def.entryType}
                  multiple
                  exclude={[selfId]}
                  selected={list}
                  onPick={(e) =>
                    onChange(list.includes(e.id) ? list.filter((x) => x !== e.id) : [...list, e.id])
                  }
                  trigger={
                    <Button variant="quiet" size="sm" aria-label={`Add to ${def.label}`}>
                      <Plus className="size-3.5" /> Add
                    </Button>
                  }
                />
              </div>
            );
          default:
            return <Input id={id} value={str} onChange={(e) => onChange(e.target.value)} />;
        }
      }}
    </FieldRow>
  );
}

function Relations({
  detail,
  nameOf,
  onOpen,
}: {
  detail: Detail;
  nameOf: (id: string) => string;
  onOpen: (id: string) => void;
}) {
  const [target, setTarget] = useState<Entry | null>(null);
  const [label, setLabel] = useState('');
  const create = useCodexMutation(codexApi.createRelation);
  const remove = useCodexMutation(codexApi.deleteRelation);
  const self = detail.entry.id;

  return (
    <Section title="Relationships">
      {detail.relations.length > 0 && (
        <ul className="mb-3 divide-y rounded-card border">
          {detail.relations.map((r) => {
            const outgoing = r.fromId === self;
            const other = outgoing ? r.toId : r.fromId;
            return (
              <li key={r.id} className="group flex items-center gap-2 px-3 py-2">
                <span className="min-w-0 flex-1 truncate">
                  {outgoing ? (
                    <>
                      <span className="text-muted">{r.label} </span>
                      <button
                        type="button"
                        className="font-medium hover:text-accent"
                        onClick={() => onOpen(other)}
                      >
                        {nameOf(other)}
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="font-medium hover:text-accent"
                        onClick={() => onOpen(other)}
                      >
                        {nameOf(other)}
                      </button>
                      <span className="text-muted"> is {r.label} this</span>
                    </>
                  )}
                </span>
                <Button
                  variant="quiet"
                  size="icon-sm"
                  aria-label={`Remove relationship with ${nameOf(other)}`}
                  className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
                  onClick={() => remove.mutate(r.id, { onError: toastError })}
                >
                  <X className="size-3.5" />
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!target || !label.trim()) return;
          create.mutate(
            { fromId: self, toId: target.id, label: label.trim() },
            {
              onSuccess: () => {
                setTarget(null);
                setLabel('');
              },
              onError: toastError,
            },
          );
        }}
      >
        <Input
          aria-label="Relationship"
          placeholder="e.g. sister of, rules, sworn enemy of"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          className="h-8 w-[16rem]"
        />
        <EntryPicker
          exclude={[self]}
          onPick={setTarget}
          trigger={
            <button type="button" className="field flex h-8 w-[12rem] items-center text-left">
              {target ? target.name : <span className="text-muted">Choose entry…</span>}
            </button>
          }
        />
        <Button type="submit" variant="secondary" size="sm" disabled={!target || !label.trim()}>
          Add relationship
        </Button>
      </form>
    </Section>
  );
}
