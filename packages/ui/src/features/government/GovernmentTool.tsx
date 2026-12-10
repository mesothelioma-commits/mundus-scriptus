import { useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  MoreHorizontal,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  OFFICE,
  currentHolder,
  deathDays,
  formatDate,
  governmentIssues,
  lawsOf,
  sortedTerms,
  successionLine,
  type Calendar,
  type Entry,
  type GovernmentDetail,
  type Law,
} from '@wb/core/shared';
import {
  codexApi,
  governmentApi,
  useCodexMutation,
  useEntries,
  useGovernment,
  useGovernments,
  useTimeline,
} from '@/lib/queries';
import { useUi } from '@/app/store';
import { cn } from '@/lib/cn';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog, Dialog } from '@/components/ui/Dialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { FieldRow, Input, Select, Textarea } from '@/components/ui/Field';
import { Menu, MenuItem } from '@/components/ui/Menu';
import { Portrait } from '@/components/ui/Portrait';
import { EntryPicker } from '@/components/EntryPicker';
import { toastError } from '@/components/ui/Toast';
import { EntryDetail } from '@/features/codex/EntryDetail';
import { useEntryDraft } from '@/features/codex/useEntryDraft';
import { DateInput } from '@/features/timeline/DateInput';
import { OfficeHolders } from './OfficePanel';
import { OrgChart } from './OrgChart';
import { SidePane } from '@/components/ui/SidePane';

export function GovernmentTool() {
  const { governmentId, openGovernment, openTool } = useUi();
  const list = useGovernments();
  const [creating, setCreating] = useState(false);

  if (governmentId && list.data?.governments.some((g) => g.id === governmentId)) {
    return <Workspace key={governmentId} id={governmentId} onBack={() => openGovernment(null)} />;
  }

  return (
    <div className="h-full overflow-y-auto px-4 sm:px-10 py-5 sm:py-8">
      <Button variant="quiet" size="sm" onClick={() => openTool(null)}>
        <ArrowLeft className="size-4" /> Tools
      </Button>
      <div className="mt-2 flex items-center justify-between gap-4 max-sm:flex-wrap max-sm:gap-y-2">
        <h1 className="text-2xl sm:text-display">Governments</h1>
        <Button onClick={() => setCreating(true)}>
          <Plus className="size-4" /> New government
        </Button>
      </div>
      {list.isPending ? null : list.data?.governments.length === 0 ? (
        <EmptyState
          title="No governments yet"
          action={<Button onClick={() => setCreating(true)}>Create a government</Button>}
        >
          Kingdoms, republics, temple hierarchies, merchant councils: who rules, who answers to
          whom, and how power passes on.
        </EmptyState>
      ) : (
        <ul className="mt-6 grid grid-cols-[repeat(auto-fill,minmax(18rem,1fr))] gap-4">
          {list.data?.governments.map((g) => (
            <li key={g.id}>
              <button
                type="button"
                onClick={() => openGovernment(g.id)}
                className="flex h-full w-full flex-col rounded-card border bg-surface p-5 text-left transition-colors hover:border-line-strong"
              >
                <div className="flex items-center gap-3">
                  <Portrait shape="shield" name={g.name} />
                  <div className="min-w-0">
                    <div className="truncate font-heading text-xl">{g.name}</div>
                    <div className="text-sm text-muted">
                      {typeof g.fields.system === 'string' ? g.fields.system : 'Government'}
                    </div>
                  </div>
                </div>
                {g.summary && <p className="mt-3 line-clamp-3 text-sm">{g.summary}</p>}
              </button>
            </li>
          ))}
        </ul>
      )}
      <NewGovernmentDialog
        open={creating}
        onOpenChange={setCreating}
        archetypes={list.data?.archetypes ?? []}
        onCreated={(id) => openGovernment(id)}
      />
    </div>
  );
}

function NewGovernmentDialog({
  open,
  onOpenChange,
  archetypes,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  archetypes: { id: string; label: string; description: string }[];
  onCreated: (id: string) => void;
}) {
  const qc = useQueryClient();
  const [name, setName] = useState('');
  const [archetype, setArchetype] = useState('feudal');
  const create = useMutation({
    mutationFn: governmentApi.create,
    onSuccess: (g) => {
      void qc.invalidateQueries({ queryKey: ['governments'] });
      void qc.invalidateQueries({ queryKey: ['entries'] });
      void qc.invalidateQueries({ queryKey: ['templates'] });
      onOpenChange(false);
      setName('');
      onCreated(g.id);
    },
    onError: toastError,
  });
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="New government"
      width="w-[40rem]"
      footer={
        <>
          <Button variant="quiet" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={!name.trim() || create.isPending}
            onClick={() => create.mutate({ name: name.trim(), archetype })}
          >
            Create government
          </Button>
        </>
      }
    >
      <FieldRow label="Name">
        {(id) => (
          <Input
            id={id}
            autoFocus
            value={name}
            placeholder="The Brine Court"
            onChange={(e) => setName(e.target.value)}
          />
        )}
      </FieldRow>
      <fieldset className="mt-5">
        <legend className="mb-1 text-sm font-medium">Starting form</legend>
        <p className="mb-3 text-xs text-muted">
          Each form adds typical offices you can rename, rearrange or delete.
        </p>
        <div className="grid grid-cols-2 gap-3">
          {archetypes.map((a) => (
            <label
              key={a.id}
              className={cn(
                'cursor-pointer rounded-card border p-3',
                archetype === a.id
                  ? 'border-accent bg-accent-soft'
                  : 'bg-surface hover:border-line-strong',
              )}
            >
              <input
                type="radio"
                name="archetype"
                className="sr-only"
                checked={archetype === a.id}
                onChange={() => setArchetype(a.id)}
              />
              <div className="font-medium">{a.label}</div>
              <div className="mt-0.5 text-sm text-muted">{a.description}</div>
            </label>
          ))}
        </div>
      </fieldset>
    </Dialog>
  );
}

type Tab = 'overview' | 'structure' | 'holders' | 'succession' | 'laws' | 'check';

function Workspace({ id, onBack }: { id: string; onBack: () => void }) {
  const detail = useGovernment(id);
  const timeline = useTimeline();
  const entries = useEntries();
  const calendarId = useUi((s) => s.calendarId);
  const [tab, setTab] = useState<Tab>('structure');
  const [selected, setSelected] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [adding, setAdding] = useState<string | null>(null);
  const qc = useQueryClient();
  const remove = useMutation({
    mutationFn: governmentApi.remove,
    onSuccess: () => {
      void qc.invalidateQueries();
      onBack();
    },
    onError: toastError,
  });

  if (detail.isPending || timeline.isPending) return <div aria-busy="true" className="h-full" />;
  if (detail.isError) return <div className="p-8 text-danger">{detail.error.message}</div>;
  const data = detail.data;
  const calendar =
    timeline.data?.calendars.find((c) => c.id === calendarId) ?? timeline.data?.calendars[0];
  const events = timeline.data?.events ?? [];
  const people = (entries.data ?? []).filter((e) => e.type === 'character');
  const nameOf = (eid: string) => entries.data?.find((e) => e.id === eid)?.name ?? 'Unknown';
  const issues = governmentIssues(data, events, nameOf);
  const selectedOffice = data.offices.find((o) => o.id === selected);

  const TABS: { id: Tab; label: string }[] = [
    { id: 'structure', label: 'Structure' },
    { id: 'overview', label: 'Overview' },
    { id: 'holders', label: 'Office holders' },
    { id: 'succession', label: 'Succession' },
    { id: 'laws', label: 'Laws' },
    { id: 'check', label: 'Consistency check' },
  ];

  return (
    <div className="flex h-full min-h-0">
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="border-b bg-surface px-4 sm:px-8 pt-3">
          <Button variant="quiet" size="sm" onClick={onBack}>
            <ArrowLeft className="size-4" /> Governments
          </Button>
          <div className="mt-1 flex items-center gap-4">
            <Portrait shape="shield" name={data.government.name} size="3rem" />
            <div className="min-w-0 flex-1">
              <h1 className="truncate text-2xl sm:text-display">{data.government.name}</h1>
              <div className="text-sm text-muted">
                {typeof data.government.fields.system === 'string'
                  ? data.government.fields.system
                  : 'Government'}{' '}
                with {data.offices.length} offices
              </div>
            </div>
            <Menu
              align="end"
              trigger={
                <Button variant="quiet" size="icon" aria-label="Government options">
                  <MoreHorizontal className="size-4" />
                </Button>
              }
            >
              <MenuItem
                danger
                icon={<Trash2 className="size-4" />}
                onSelect={() => setConfirmDelete(true)}
              >
                Delete government
              </MenuItem>
            </Menu>
          </div>
          <nav aria-label="Government sections" className="mt-3 -mb-px flex gap-1 overflow-x-auto">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                aria-current={tab === t.id ? 'page' : undefined}
                className={cn(
                  'flex items-center gap-1.5 border-b-2 px-3 py-2 whitespace-nowrap',
                  tab === t.id
                    ? 'border-accent font-medium'
                    : 'border-transparent text-muted hover:text-ink',
                )}
              >
                {t.label}
                {t.id === 'check' && issues.length > 0 && (
                  <span className="rounded-full bg-warning px-1.5 text-xs text-on-accent tabular-nums">
                    {issues.length}
                  </span>
                )}
              </button>
            ))}
          </nav>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {tab === 'structure' && (
            <OrgChart
              government={data.government}
              offices={data.offices}
              people={people}
              selected={selected}
              onSelect={setSelected}
              onAdd={setAdding}
            />
          )}
          {tab === 'overview' && <EntryDetail id={data.government.id} />}
          {tab === 'holders' && calendar && (
            <HoldersTable data={data} calendar={calendar} nameOf={nameOf} onSelect={setSelected} />
          )}
          {tab === 'succession' && <Succession government={data.government} events={events} />}
          {tab === 'laws' && calendar && <Laws government={data.government} calendar={calendar} />}
          {tab === 'check' && (
            <div className="mx-auto max-w-[48rem] px-4 sm:px-8 py-6">
              <p className="mb-4 text-muted">
                Contradictions and gaps. Deaths come from Death events on the timeline.
              </p>
              {issues.length === 0 ? (
                <p className="rounded-card border border-success p-4">No problems found.</p>
              ) : (
                <ul className="space-y-2">
                  {issues.map((i) => (
                    <li
                      key={i.id}
                      className="flex items-center gap-3 rounded-card border bg-surface p-3"
                    >
                      <AlertTriangle
                        className="size-4 shrink-0 text-warning"
                        aria-label="Warning"
                      />
                      <span className="flex-1">{i.message}</span>
                      {i.entryId && (
                        <Button variant="quiet" size="sm" onClick={() => setSelected(i.entryId!)}>
                          Fix
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </div>

      {selectedOffice && calendar && (
        <SidePane
          open
          onOpenChange={(o) => !o && setSelected(null)}
          ownHeader
          title="Office"
          ariaLabel="Office"
          className="flex w-[27rem] shrink-0 flex-col border-l bg-panel"
        >
          <div className="flex justify-end border-b px-2 py-1.5">
            <Button
              variant="quiet"
              size="icon-sm"
              aria-label="Close"
              onClick={() => setSelected(null)}
            >
              <X className="size-4" />
            </Button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto pt-4">
            <OfficeHolders
              key={selectedOffice.id}
              office={selectedOffice}
              calendar={calendar}
              events={events}
            />
            <EntryDetail
              key={`d-${selectedOffice.id}`}
              id={selectedOffice.id}
              compact
              onDeleted={() => setSelected(null)}
            />
          </div>
        </SidePane>
      )}

      <AddOfficeDialog
        parentId={adding}
        onClose={() => setAdding(null)}
        onCreated={setSelected}
        parentName={adding === data.government.id ? data.government.name : nameOf(adding ?? '')}
      />
      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={`Delete ${data.government.name}?`}
        description={`This deletes the government and its ${data.offices.length} offices. People who held them are not affected.`}
        confirmLabel="Delete government"
        pending={remove.isPending}
        onConfirm={() => remove.mutate(data.government.id)}
      />
    </div>
  );
}

function AddOfficeDialog({
  parentId,
  parentName,
  onClose,
  onCreated,
}: {
  parentId: string | null;
  parentName: string;
  onClose: () => void;
  onCreated: (id: string) => void;
}) {
  const [name, setName] = useState('');
  const create = useCodexMutation(codexApi.createEntry);
  const submit = () =>
    parentId &&
    create.mutate(
      { type: OFFICE, name: name.trim(), parentId, fields: { holders: [] } },
      {
        onSuccess: (e) => {
          setName('');
          onClose();
          onCreated(e.id);
        },
        onError: toastError,
      },
    );
  return (
    <Dialog
      open={!!parentId}
      onOpenChange={(o) => !o && onClose()}
      title="Add an office"
      description={`It will answer to ${parentName}.`}
      width="w-[26rem]"
      footer={
        <>
          <Button variant="quiet" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={!name.trim() || create.isPending} onClick={submit}>
            Add office
          </Button>
        </>
      }
    >
      <FieldRow label="Title of the office">
        {(id) => (
          <Input
            id={id}
            autoFocus
            value={name}
            placeholder="Master of Coin"
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && name.trim() && submit()}
          />
        )}
      </FieldRow>
    </Dialog>
  );
}

function HoldersTable({
  data,
  calendar,
  nameOf,
  onSelect,
}: {
  data: GovernmentDetail;
  calendar: Calendar;
  nameOf: (id: string) => string;
  onSelect: (id: string) => void;
}) {
  const fmt = (d: number | null) => (d === null ? 'Unknown' : formatDate(calendar.def, d, 'year'));
  return (
    <div className="px-4 sm:px-8 py-6">
      <div className="overflow-x-auto rounded-card border bg-surface">
        <table className="w-full text-left text-sm">
          <thead className="border-b text-muted">
            <tr>
              {['Office', 'Held by', 'Since', 'How', 'Before them'].map((h) => (
                <th key={h} scope="col" className="px-3 py-2 font-medium">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {data.offices.map((o) => {
              const now = currentHolder(o);
              const past = sortedTerms(o).filter((t) => t !== now);
              return (
                <tr
                  key={o.id}
                  className="cursor-pointer hover:bg-bg"
                  onClick={() => onSelect(o.id)}
                >
                  <td className="px-3 py-2">
                    <button
                      type="button"
                      className="font-medium hover:text-accent"
                      onClick={() => onSelect(o.id)}
                    >
                      {o.name}
                    </button>
                  </td>
                  <td className="px-3 py-2">
                    {now ? nameOf(now.holderId) : <span className="text-warning">Vacant</span>}
                  </td>
                  <td className="px-3 py-2">{now ? fmt(now.from) : ''}</td>
                  <td className="px-3 py-2">{now?.how ?? ''}</td>
                  <td className="px-3 py-2 text-muted">
                    {past.map((t) => nameOf(t.holderId)).join(', ')}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Succession({ government, events }: { government: Entry; events: Entry[] }) {
  const { draft, setField } = useEntryDraft(government);
  const entries = useEntries();
  const line = successionLine(draft);
  const deaths = deathDays(events);
  const nameOf = (id: string) => entries.data?.find((e) => e.id === id)?.name ?? 'Unknown';
  const save = (next: string[]) => setField('successionLine', next);
  const move = (i: number, delta: number) => {
    const j = i + delta;
    if (j < 0 || j >= line.length) return;
    const next = [...line];
    [next[i], next[j]] = [next[j]!, next[i]!];
    save(next);
  };
  return (
    <div className="mx-auto max-w-[40rem] px-4 sm:px-8 py-6">
      <p className="mb-1 text-muted">
        Who inherits, in order.{' '}
        {typeof draft.fields.succession === 'string' && (
          <span>Power passes by: {draft.fields.succession.toLowerCase()}.</span>
        )}
      </p>
      <p className="mb-4 text-xs text-muted">
        Anyone with a Death event on the timeline is marked.
      </p>
      {line.length === 0 ? (
        <p className="mb-3 text-sm text-muted">No heirs named yet.</p>
      ) : (
        <ol className="mb-3 space-y-1.5">
          {line.map((id, i) => (
            <li
              key={id}
              className="flex items-center gap-3 rounded-card border bg-surface px-3 py-2"
            >
              <span className="w-6 text-right text-muted tabular-nums">{i + 1}</span>
              <span className={cn('flex-1', deaths.has(id) && 'text-muted line-through')}>
                {nameOf(id)}
              </span>
              {deaths.has(id) && <span className="text-xs text-muted">Deceased</span>}
              <Button
                variant="quiet"
                size="icon-sm"
                aria-label={`Move ${nameOf(id)} up`}
                disabled={i === 0}
                onClick={() => move(i, -1)}
              >
                <ArrowUp className="size-3.5" />
              </Button>
              <Button
                variant="quiet"
                size="icon-sm"
                aria-label={`Move ${nameOf(id)} down`}
                disabled={i === line.length - 1}
                onClick={() => move(i, 1)}
              >
                <ArrowDown className="size-3.5" />
              </Button>
              <Button
                variant="quiet"
                size="icon-sm"
                aria-label={`Remove ${nameOf(id)}`}
                onClick={() => save(line.filter((x) => x !== id))}
              >
                <X className="size-3.5" />
              </Button>
            </li>
          ))}
        </ol>
      )}
      <EntryPicker
        type="character"
        exclude={line}
        onPick={(e) => save([...line, e.id])}
        trigger={
          <Button variant="secondary" size="sm">
            <Plus className="size-3.5" /> Add an heir
          </Button>
        }
      />
    </div>
  );
}

function Laws({ government, calendar }: { government: Entry; calendar: Calendar }) {
  const { draft, setField } = useEntryDraft(government);
  const laws = lawsOf(draft);
  const save = (next: Law[]) => setField('laws', next);
  const change = (id: string, patch: Partial<Law>) =>
    save(laws.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  const add = () =>
    save([
      ...laws,
      { id: crypto.randomUUID(), title: '', text: '', enacted: null, status: 'In force' },
    ]);
  return (
    <div className="mx-auto max-w-[52rem] px-4 sm:px-8 py-6">
      <div className="mb-4 flex items-start justify-between gap-4 max-sm:flex-wrap max-sm:gap-y-2">
        <p className="text-muted">
          The laws that matter to your story: what is forbidden, who may do what, and what it costs
          to break them.
        </p>
        <Button onClick={add}>
          <Plus className="size-4" /> Add a law
        </Button>
      </div>
      {laws.length === 0 ? (
        <EmptyState
          title="No laws yet"
          action={<Button onClick={add}>Write the first law</Button>}
        />
      ) : (
        <ul className="space-y-3">
          {laws.map((l) => (
            <li key={l.id} className="rounded-card border bg-surface p-4">
              <div className="flex items-center gap-3">
                <input
                  aria-label="Law title"
                  value={l.title}
                  placeholder="Name this law"
                  onChange={(e) => change(l.id, { title: e.target.value })}
                  className={cn(
                    'min-w-0 flex-1 bg-transparent font-heading text-lg outline-none placeholder:text-muted',
                    l.status !== 'In force' && 'text-muted line-through',
                  )}
                />
                <Select
                  aria-label="Status"
                  value={l.status}
                  onChange={(e) => change(l.id, { status: e.target.value as Law['status'] })}
                  className="h-8 w-auto"
                >
                  <option>In force</option>
                  <option>Repealed</option>
                  <option>Ignored</option>
                </Select>
                <Button
                  variant="quiet"
                  size="icon-sm"
                  aria-label={`Remove ${l.title || 'law'}`}
                  onClick={() => save(laws.filter((x) => x.id !== l.id))}
                >
                  <Trash2 className="size-3.5" />
                </Button>
              </div>
              <Textarea
                aria-label="What the law says"
                placeholder="What the law says, and the penalty for breaking it"
                value={l.text}
                onChange={(e) => change(l.id, { text: e.target.value })}
                className="mt-3"
              />
              <div className="mt-2 flex items-center gap-2 text-sm">
                <span className="text-muted">Enacted</span>
                <DateInput
                  label="Enacted"
                  calendar={calendar.def}
                  value={l.enacted}
                  precision="year"
                  onChange={(v) => change(l.id, { enacted: v })}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
