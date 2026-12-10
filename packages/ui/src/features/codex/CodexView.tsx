import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Eye,
  EyeOff,
  PanelRight,
  Plus,
  ScanText,
  Search,
  Settings2,
  Trash2,
} from 'lucide-react';
import type { Entry, EntryTemplate } from '@wb/core/shared';
import { assetUrl } from '@/lib/api';
import {
  codexApi,
  useCodexMutation,
  useEntries,
  useHiddenTypes,
  useTemplates,
} from '@/lib/queries';
import { useUi } from '@/app/store';
import { cn } from '@/lib/cn';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog, Dialog } from '@/components/ui/Dialog';
import { ContextMenu, ContextMenuItem, ContextMenuSeparator } from '@/components/ui/Menu';
import { EmptyState } from '@/components/ui/EmptyState';
import { FieldRow, Input, Select } from '@/components/ui/Field';
import { Portrait } from '@/components/ui/Portrait';
import { toastError } from '@/components/ui/Toast';
import { EntryDetail } from './EntryDetail';
import { TemplateManager } from './TemplateManager';
import { useEntryUnderline } from '@/features/reference/HighlightSettings';
import { useLayout } from '@/lib/layout';
import { useBackHandler } from '@/lib/back';

export function CodexView() {
  const { codexEntryId, codexType, openEntry, setCodexType } = useUi();
  const allTemplates = useTemplates();
  const allEntries = useEntries();
  // Types belonging to switched-off tools stay out of the codex lists.
  const hidden = useHiddenTypes();
  const templates = {
    ...allTemplates,
    data: allTemplates.data?.filter((t) => !hidden.has(t.type)),
  };
  const entries = { ...allEntries, data: allEntries.data?.filter((e) => !hidden.has(e.type)) };
  const [managing, setManaging] = useState(false);
  const [creating, setCreating] = useState(false);
  const [q, setQ] = useState('');

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const e of entries.data ?? []) c[e.type] = (c[e.type] ?? 0) + 1;
    return c;
  }, [entries.data]);

  const current = templates.data?.find((t) => t.type === codexType) ?? null;
  const body = managing ? (
    <TemplateManager onDone={() => setManaging(false)} />
  ) : codexEntryId ? (
    <>
      <div className="sticky top-0 z-10 border-b bg-bg/90 px-6 py-2 backdrop-blur max-sm:px-2">
        <Button variant="quiet" size="sm" onClick={() => openEntry(null)}>
          <ArrowLeft className="size-4" /> {current ? current.plural : 'All entries'}
        </Button>
      </div>
      <EntryDetail id={codexEntryId} onDeleted={() => openEntry(null)} />
    </>
  ) : (
    <EntryGrid
      type={current}
      entries={(entries.data ?? []).filter((e) => !codexType || e.type === codexType)}
      templates={templates.data ?? []}
      q={q}
      setQ={setQ}
      onNew={() => setCreating(true)}
      onOpen={openEntry}
      loading={entries.isPending}
    />
  );
  const newDialog = (
    <NewEntryDialog
      open={creating}
      onOpenChange={setCreating}
      templates={templates.data ?? []}
      defaultType={codexType ?? templates.data?.[0]?.type ?? ''}
      onCreated={(e) => {
        setCreating(false);
        setManaging(false);
        openEntry(e.id);
      }}
    />
  );
  const wide = useLayout().size === 'expanded';
  // On phones an entry opened from the list closes again with Back.
  useBackHandler(!!codexEntryId, () => openEntry(null));
  useBackHandler(managing, () => setManaging(false));

  const chooseType = (type: string | null) => {
    setManaging(false);
    setCodexType(type);
  };

  if (!wide) {
    return (
      <div className="flex h-full min-h-0 flex-col">
        {!codexEntryId && !managing && (
          <nav
            aria-label="Entry types"
            data-scroll-x
            className="flex shrink-0 items-center gap-1.5 overflow-x-auto border-b bg-surface px-3 py-2 [scrollbar-width:none]"
          >
            <TypeChip
              active={!codexType}
              onClick={() => chooseType(null)}
              label="Everything"
              count={entries.data?.length ?? 0}
            />
            {templates.data?.map((t) => (
              <TypeChip
                key={t.type}
                active={codexType === t.type}
                onClick={() => chooseType(t.type)}
                label={t.plural}
                count={counts[t.type] ?? 0}
              />
            ))}
            <Button
              variant="quiet"
              size="sm"
              className="shrink-0"
              onClick={() => setManaging(true)}
              aria-label="Entry types and fields"
            >
              <Settings2 className="size-4" />
            </Button>
          </nav>
        )}
        <div className="min-h-0 min-w-0 flex-1 overflow-y-auto">{body}</div>
        {newDialog}
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0">
      <nav
        aria-label="Entry types"
        className="flex w-[14rem] shrink-0 flex-col border-r bg-surface"
      >
        <div className="flex items-center justify-between border-b px-3 py-2 max-sm:flex-wrap max-sm:gap-y-2">
          <h2 className="font-ui text-sm font-medium text-muted">Codex</h2>
          <Button
            variant="quiet"
            size="icon-sm"
            aria-label="New entry"
            onClick={() => setCreating(true)}
          >
            <Plus className="size-4" />
          </Button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-1.5">
          <TypeButton
            active={!codexType && !managing}
            onClick={() => {
              setManaging(false);
              setCodexType(null);
            }}
            label="Everything"
            count={entries.data?.length ?? 0}
          />
          {templates.data?.map((t) => (
            <TypeButton
              key={t.type}
              active={codexType === t.type && !managing}
              onClick={() => {
                setManaging(false);
                setCodexType(t.type);
              }}
              label={t.plural}
              count={counts[t.type] ?? 0}
              icon={<Portrait shape={t.shape} name={t.label} size="1.25rem" />}
            />
          ))}
        </div>
        <div className="border-t p-2">
          <Button variant="quiet" size="sm" className="w-full" onClick={() => setManaging(true)}>
            <Settings2 className="size-3.5" /> Entry types and fields
          </Button>
        </div>
      </nav>

      <div className="min-w-0 flex-1 overflow-y-auto">{body}</div>

      {newDialog}
    </div>
  );
}

function TypeButton({
  active,
  onClick,
  label,
  count,
  icon,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  count: number;
  icon?: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? 'true' : undefined}
      className={cn(
        'flex h-8 w-full items-center gap-2 rounded-control px-2 text-left',
        active ? 'bg-accent-soft font-medium' : 'hover:bg-bg',
      )}
    >
      {icon ?? <span className="size-5" />}
      <span className="min-w-0 flex-1 truncate">{label}</span>
      <span className="text-xs text-muted tabular-nums">{count}</span>
    </button>
  );
}

function TypeChip({
  active,
  onClick,
  label,
  count,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  count: number;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? 'true' : undefined}
      className={cn(
        'flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-sm whitespace-nowrap touch:h-9',
        active ? 'border-accent bg-accent-soft font-medium text-ink' : 'bg-surface text-muted',
      )}
    >
      {label}
      <span className="text-xs tabular-nums opacity-70">{count}</span>
    </button>
  );
}

function EntryGrid({
  type,
  entries,
  templates,
  q,
  setQ,
  onNew,
  onOpen,
  loading,
}: {
  type: EntryTemplate | null;
  entries: Entry[];
  templates: EntryTemplate[];
  q: string;
  setQ: (q: string) => void;
  onNew: () => void;
  onOpen: (id: string) => void;
  loading: boolean;
}) {
  const showInPanel = useUi((s) => s.showInPanel);
  const underline = useEntryUnderline();
  const remove = useCodexMutation(codexApi.deleteEntry);
  const [deleting, setDeleting] = useState<Entry | null>(null);
  const needle = q.trim().toLocaleLowerCase();
  const shown = needle
    ? entries.filter(
        (e) =>
          e.name.toLocaleLowerCase().includes(needle) ||
          e.aliases.some((a) => a.toLocaleLowerCase().includes(needle)) ||
          e.tags.some((t) => t.toLocaleLowerCase().includes(needle)) ||
          e.summary.toLocaleLowerCase().includes(needle),
      )
    : entries;
  const tpl = (t: string) => templates.find((x) => x.type === t);
  const parentName = (id: string | null) =>
    id ? entries.find((e) => e.id === id)?.name : undefined;

  return (
    <div className="px-4 py-6 max-sm:py-4 sm:px-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl sm:text-display">{type ? type.plural : 'Everything'}</h1>
        <div className="flex items-center gap-3 max-sm:w-full">
          <div className="relative max-sm:min-w-0 max-sm:flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted" />
            <Input
              aria-label="Filter entries"
              placeholder="Filter by name, alias or tag"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              className="w-[16rem] pl-8 max-sm:w-full"
            />
          </div>
          <Button onClick={onNew}>
            <Plus className="size-4" />
            <span className="max-sm:sr-only">
              New {type ? type.label.toLocaleLowerCase() : 'entry'}
            </span>
          </Button>
        </div>
      </div>

      {loading ? null : entries.length === 0 ? (
        <EmptyState
          title={type ? `No ${type.plural.toLocaleLowerCase()} yet` : 'Your codex is empty'}
          action={<Button onClick={onNew}>Create the first one</Button>}
        >
          Entries you add here can be mentioned while you write, and show up on hover.
        </EmptyState>
      ) : shown.length === 0 ? (
        <p className="mt-10 text-muted">Nothing matches “{q}”.</p>
      ) : (
        <ul className="mt-6 grid grid-cols-[repeat(auto-fill,var(--wb-card-width))] gap-4 max-sm:mt-4 max-sm:grid-cols-1 max-sm:gap-3">
          {shown.map((e) => {
            const t = tpl(e.type);
            const where = parentName(e.parentId);
            return (
              <li key={e.id} className="relative">
                <ContextMenu
                  touchLabel={`Options for ${e.name}`}
                  menu={
                    <>
                      <ContextMenuItem
                        icon={<Eye className="size-4" />}
                        onSelect={() => onOpen(e.id)}
                      >
                        Open
                      </ContextMenuItem>
                      <ContextMenuItem
                        icon={<PanelRight className="size-4" />}
                        onSelect={() => showInPanel(e.id)}
                      >
                        Show in reference panel
                      </ContextMenuItem>
                      {underline.entryOff(e.id) ? (
                        <ContextMenuItem
                          icon={<ScanText className="size-4" />}
                          onSelect={() => underline.set(e.id, true)}
                        >
                          Underline in manuscript
                        </ContextMenuItem>
                      ) : (
                        <ContextMenuItem
                          icon={<EyeOff className="size-4" />}
                          onSelect={() => underline.set(e.id, false)}
                        >
                          Don’t underline in manuscript
                        </ContextMenuItem>
                      )}
                      <ContextMenuSeparator />
                      <ContextMenuItem
                        danger
                        icon={<Trash2 className="size-4" />}
                        onSelect={() => setDeleting(e)}
                      >
                        Delete {e.name}…
                      </ContextMenuItem>
                    </>
                  }
                >
                  <button
                    type="button"
                    aria-description="Right-click for more options"
                    onClick={() => onOpen(e.id)}
                    className="flex h-full w-card min-h-[var(--wb-card-min-height)] max-sm:min-h-0 max-sm:w-full flex-col overflow-hidden rounded-card border bg-surface p-[var(--wb-card-padding)] text-left transition-colors hover:border-line-strong"
                  >
                    {e.image && (
                      // The entry's photo, edge to edge across the top of the card.
                      <img
                        src={assetUrl(e.image) ?? ''}
                        alt=""
                        data-testid="card-photo"
                        className="-mx-[var(--wb-card-padding)] -mt-[var(--wb-card-padding)] mb-3 aspect-[16/10] w-[calc(100%+2*var(--wb-card-padding))] max-w-none object-cover"
                      />
                    )}
                    <div className="flex items-center gap-3">
                      {!e.image && <Portrait shape={t?.shape ?? 'circle'} name={e.name} />}
                      <div className="min-w-0">
                        <div className="truncate font-heading text-lg">{e.name}</div>
                        <div className="truncate text-sm text-muted">
                          {t?.label ?? e.type}
                          {where ? ` in ${where}` : ''}
                        </div>
                      </div>
                    </div>
                    {e.summary && <p className="mt-3 line-clamp-3 text-sm">{e.summary}</p>}
                    {e.tags.length > 0 && (
                      <div className="mt-auto flex flex-wrap gap-x-3 pt-3 text-xs text-muted">
                        {e.tags.slice(0, 3).map((tag) => (
                          <span key={tag}>{tag}</span>
                        ))}
                      </div>
                    )}
                  </button>
                </ContextMenu>
              </li>
            );
          })}
        </ul>
      )}
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete ${deleting?.name ?? ''}?`}
        description="Links to it in your manuscript will show as plain text. This can't be undone."
        confirmLabel="Delete entry"
        pending={remove.isPending}
        onConfirm={() => {
          if (!deleting) return;
          remove.mutate(deleting.id, {
            onSuccess: () => setDeleting(null),
            onError: toastError,
          });
        }}
      />
    </div>
  );
}

export function NewEntryDialog({
  open,
  onOpenChange,
  templates,
  defaultType,
  defaultName = '',
  onCreated,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  templates: EntryTemplate[];
  defaultType: string;
  defaultName?: string;
  onCreated: (e: Entry) => void;
}) {
  const [name, setName] = useState(defaultName);
  const [type, setType] = useState(defaultType);
  const [shownFor, setShownFor] = useState(false);
  const create = useCodexMutation(codexApi.createEntry);
  if (open !== shownFor) {
    setShownFor(open);
    if (open) {
      setName(defaultName);
      setType(defaultType);
    }
  }
  const submit = () =>
    create.mutate({ name: name.trim(), type }, { onSuccess: onCreated, onError: toastError });

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="New entry"
      width="w-[28rem]"
      footer={
        <>
          <Button variant="quiet" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button disabled={!name.trim() || !type || create.isPending} onClick={submit}>
            Create entry
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        <FieldRow label="Name">
          {(id) => (
            <Input
              id={id}
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && name.trim() && submit()}
            />
          )}
        </FieldRow>
        <FieldRow label="Type">
          {(id) => (
            <Select id={id} value={type} onChange={(e) => setType(e.target.value)}>
              {templates.map((t) => (
                <option key={t.type} value={t.type}>
                  {t.label}
                </option>
              ))}
            </Select>
          )}
        </FieldRow>
      </div>
    </Dialog>
  );
}
