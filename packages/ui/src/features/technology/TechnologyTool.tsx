import { useEffect, useRef, useState } from 'react';
import {
  Background,
  BaseEdge,
  Controls,
  Handle,
  MarkerType,
  Position,
  ReactFlow,
  getSmoothStepPath,
  type Edge,
  type EdgeProps,
  type ReactFlowInstance,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  Plus,
  Sprout,
  Trash2,
  X,
} from 'lucide-react';
import {
  TECHNOLOGY,
  TECH_CATEGORIES,
  formatDate,
  techData,
  techDepths,
  techIssues,
  type CalendarDef,
  type Entry,
  type Era,
} from '@wb/core/shared';
import {
  codexApi,
  techApi,
  useCodexMutation,
  useEntries,
  useSaveTechSettings,
  useTechnology,
  useTemplates,
  useTimeline,
} from '@/lib/queries';
import { useUi } from '@/app/store';
import { cn } from '@/lib/cn';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { FieldRow, Input, Select } from '@/components/ui/Field';
import { toastError } from '@/components/ui/Toast';
import { EntryDetail } from '@/features/codex/EntryDetail';
import { DateInput } from '@/features/timeline/DateInput';
import { SidePane } from '@/components/ui/SidePane';

type Tab = 'tree' | 'eras-view' | 'holders' | 'eras' | 'check';

/** Does `id` need `target`, directly or through other technologies? */
function needs(techs: Entry[], id: string, target: string): boolean {
  const byId = new Map(techs.map((t) => [t.id, t]));
  const seen = new Set<string>();
  const stack = [id];
  while (stack.length) {
    const cur = stack.pop()!;
    if (cur === target) return true;
    if (seen.has(cur)) continue;
    seen.add(cur);
    const t = byId.get(cur);
    if (t) stack.push(...techData(t).prerequisites);
  }
  return false;
}

export function TechnologyTool() {
  const { techId, openTechnology, openTool } = useUi();
  const data = useTechnology();
  const timeline = useTimeline();
  const entries = useEntries();
  const [tab, setTab] = useState<Tab>('tree');
  const [creating, setCreating] = useState(false);
  const starter = useCodexMutation(techApi.addStarter);

  const techs = data.data?.technologies ?? [];
  const eras = data.data?.settings.eras ?? [];
  const calendar = timeline.data?.calendars[0]?.def ?? null;
  const all = entries.data ?? [];
  const nameOf = (id: string) => all.find((e) => e.id === id)?.name ?? 'Unknown';
  const year = (d: number) => (calendar ? formatDate(calendar, d, 'year') : String(d));
  const issues = techIssues(techs, eras, nameOf, year);
  const selected = techId && techs.some((t) => t.id === techId) ? techId : null;
  const select = (id: string | null) => openTechnology(id);

  const TABS: { id: Tab; label: string }[] = [
    { id: 'tree', label: 'Tech tree' },
    { id: 'eras-view', label: 'By era' },
    { id: 'holders', label: 'Who has what' },
    { id: 'eras', label: 'Eras' },
    { id: 'check', label: 'Consistency check' },
  ];
  const addStarter = () =>
    starter.mutate(undefined, {
      onSuccess: (r) =>
        r.added === 0 &&
        toastError(new Error('Every technology in the example tree is already here.')),
      onError: toastError,
    });

  if (data.isPending) return <div aria-busy="true" className="h-full" />;
  if (data.isError) return <div className="p-8 text-danger">{data.error.message}</div>;

  const empty = techs.length === 0 && tab !== 'eras';

  return (
    <div className="flex h-full min-h-0">
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="border-b bg-surface px-4 sm:px-8 pt-3">
          <Button variant="quiet" size="sm" onClick={() => openTool(null)}>
            <ArrowLeft className="size-4" /> Tools
          </Button>
          <div className="mt-1 flex flex-wrap items-center justify-between gap-4 max-sm:gap-2">
            <div>
              <h1 className="text-2xl sm:text-display">Technology</h1>
              <div className="text-sm text-muted">
                {techs.length === 1 ? '1 technology' : `${techs.length} technologies`} across{' '}
                {eras.length} eras
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {techs.length > 0 && (
                <Button variant="secondary" onClick={addStarter} disabled={starter.isPending}>
                  <Sprout className="size-4" /> Add example tree
                </Button>
              )}
              <Button onClick={() => setCreating(true)}>
                <Plus className="size-4" /> New technology
              </Button>
            </div>
          </div>
          <nav aria-label="Technology sections" className="mt-3 -mb-px flex gap-1 overflow-x-auto">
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
                  <span className="rounded-full bg-warning px-1.5 text-xs text-on-accent">
                    {issues.length}
                  </span>
                )}
              </button>
            ))}
          </nav>
        </header>

        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
          {empty ? (
            <EmptyState
              title="No technologies yet"
              action={
                <div className="flex gap-2">
                  <Button onClick={() => setCreating(true)}>Add a technology</Button>
                  <Button variant="secondary" onClick={addStarter} disabled={starter.isPending}>
                    Start from an example tree
                  </Button>
                </div>
              }
            >
              What your world can build, what each invention needs first, and who has it. The
              example tree gives you a few technologies for your genre to edit or delete.
            </EmptyState>
          ) : (
            <>
              {tab === 'tree' && (
                <TechTree techs={techs} eras={eras} selected={selected} onSelect={select} />
              )}
              {tab === 'eras-view' && (
                <ByEra techs={techs} eras={eras} selected={selected} onSelect={select} />
              )}
              {tab === 'holders' && <Holders techs={techs} all={all} onSelect={select} />}
              {tab === 'eras' && (
                <ErasEditor key={eras.map((e) => e.id).join()} eras={eras} techs={techs} />
              )}
              {tab === 'check' && (
                <div className="mx-auto w-full max-w-[48rem] px-4 sm:px-8 py-6">
                  <p className="mb-4 text-muted">
                    Anachronisms and contradictions in the tree. Some may be deliberate, like a lost
                    art that survives in one place.
                  </p>
                  {issues.length === 0 ? (
                    <p className="rounded-card border border-success p-4">Nothing to fix.</p>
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
                            <Button variant="quiet" size="sm" onClick={() => select(i.entryId!)}>
                              Show
                            </Button>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {selected && (
        <SidePane
          open
          onOpenChange={(o) => !o && select(null)}
          ownHeader
          title="Selected technology"
          ariaLabel="Selected technology"
          className="flex w-[27rem] shrink-0 flex-col border-l bg-panel"
        >
          <div className="flex justify-end border-b px-2 py-1.5">
            <Button variant="quiet" size="icon-sm" aria-label="Close" onClick={() => select(null)}>
              <X className="size-4" />
            </Button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            <TechPanel
              tech={techs.find((t) => t.id === selected)!}
              techs={techs}
              eras={eras}
              calendar={calendar}
              onSelect={select}
            />
            <EntryDetail key={selected} id={selected} compact onDeleted={() => select(null)} />
          </div>
        </SidePane>
      )}

      <NewTechDialog open={creating} onOpenChange={setCreating} eras={eras} onCreated={select} />
    </div>
  );
}

// The tree

const COL = 290;
const ROW = 88;

type TechNodeData = {
  name: string;
  meta: string;
  status: string | null;
  selected: boolean;
  related: boolean;
};

function TechNode({ data }: NodeProps<Node<TechNodeData>>) {
  const faded = data.status === 'Lost' || data.status === 'Obsolete';
  const tentative = data.status === 'Theoretical' || data.status === 'Prototype';
  return (
    <div
      className={cn(
        'w-[13.5rem] rounded-card border bg-surface px-3 py-2 shadow-pop',
        (faded || tentative) && 'border-dashed',
        faded && 'bg-panel text-muted',
        data.related && 'border-line-strong',
        data.selected && 'border-accent outline-2 outline-accent',
      )}
    >
      <Handle
        type="target"
        position={Position.Left}
        className="size-2.5! border-surface! bg-line-strong!"
      />
      <div className="truncate font-heading text-md">{data.name}</div>
      <div className="truncate text-xs text-muted">
        {data.meta}
        {data.status && data.status !== 'Common' && (
          <span className="italic">
            {data.meta ? ', ' : ''}
            {data.status.toLowerCase()}
          </span>
        )}
      </div>
      <Handle
        type="source"
        position={Position.Right}
        className="size-2.5! border-surface! bg-accent!"
      />
    </div>
  );
}

const nodeTypes = { tech: TechNode };

/** Bend in the gap just before the target, so arrows into a column never look like branches of another. */
function PrereqEdge({
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  style,
  markerEnd,
  interactionWidth,
}: EdgeProps) {
  const [path] = getSmoothStepPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
    centerX: targetX - 36,
    borderRadius: 8,
  });
  return (
    <BaseEdge path={path} style={style} markerEnd={markerEnd} interactionWidth={interactionWidth} />
  );
}

const edgeTypes = { prereq: PrereqEdge };

function TechTree({
  techs,
  eras,
  selected,
  onSelect,
}: {
  techs: Entry[];
  eras: Era[];
  selected: string | null;
  onSelect: (id: string) => void;
}) {
  const update = useCodexMutation(codexApi.updateEntry);
  const [removing, setRemoving] = useState<{ from: string; to: string } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const [flow, setFlow] = useState<ReactFlowInstance<Node<TechNodeData>, Edge> | null>(null);
  // Refit when the canvas changes size (the side panel opening or closing).
  useEffect(() => {
    const el = box.current;
    if (!el || !flow) return;
    // Wait a frame so React Flow has measured the new size before fitting to it.
    const ro = new ResizeObserver(() =>
      requestAnimationFrame(
        () => void flow.fitView({ padding: '4%', minZoom: 0.75, maxZoom: 1, duration: 200 }),
      ),
    );
    ro.observe(el);
    return () => ro.disconnect();
  }, [flow]);
  const depths = techDepths(techs);
  const byId = new Map(techs.map((t) => [t.id, t]));
  const eraName = (id: string | null) => eras.find((e) => e.id === id)?.name ?? '';
  const eraIdx = (id: string | null) => {
    const i = eras.findIndex((e) => e.id === id);
    return i < 0 ? eras.length : i;
  };
  const name = (id: string) => byId.get(id)?.name ?? '?';

  // Columns by depth, ordered inside by era then name, so the tree reads left to right.
  const columns = new Map<number, Entry[]>();
  for (const t of techs) {
    const d = depths.get(t.id) ?? 0;
    columns.set(d, [...(columns.get(d) ?? []), t]);
  }
  const position = new Map<string, { x: number; y: number }>();
  for (const [d, list] of columns) {
    list
      .sort(
        (a, b) =>
          eraIdx(techData(a).eraId) - eraIdx(techData(b).eraId) || a.name.localeCompare(b.name),
      )
      .forEach((t, i) => position.set(t.id, { x: d * COL, y: i * ROW }));
  }

  const related = new Set<string>();
  if (selected) {
    const s = byId.get(selected);
    if (s) for (const p of techData(s).prerequisites) related.add(p);
    for (const t of techs)
      if (techData(t).prerequisites.includes(selected ?? '')) related.add(t.id);
  }

  const nodes: Node<TechNodeData>[] = techs.map((t) => {
    const d = techData(t);
    return {
      id: t.id,
      type: 'tech',
      position: position.get(t.id)!,
      draggable: false,
      data: {
        name: t.name,
        meta: [typeof t.fields.category === 'string' ? t.fields.category : '', eraName(d.eraId)]
          .filter(Boolean)
          .join(', '),
        status: d.status,
        selected: t.id === selected,
        related: related.has(t.id),
      },
    };
  });

  const edges: Edge[] = techs.flatMap((t) =>
    techData(t)
      .prerequisites.filter((p) => byId.has(p))
      .map((p) => {
        const hot = selected === t.id || selected === p;
        const color = hot ? 'var(--wb-accent)' : 'var(--wb-line-strong)';
        return {
          id: `${p}>${t.id}`,
          source: p,
          target: t.id,
          type: 'prereq',
          style: { stroke: color, strokeWidth: hot ? 2.5 : 1.5 },
          markerEnd: { type: MarkerType.ArrowClosed, color },
          interactionWidth: 16,
        };
      }),
  );

  const addPrereq = (source: string, target: string) => {
    if (source === target) return;
    const t = byId.get(target);
    if (!t) return;
    if (needs(techs, source, target)) {
      toastError(
        new Error(`${name(source)} already needs ${name(target)}, so that would make a loop.`),
      );
      return;
    }
    const prereqs = techData(t).prerequisites;
    if (prereqs.includes(source)) return;
    update.mutate(
      { id: target, fieldsPatch: { prerequisites: [...prereqs, source] } },
      { onError: toastError },
    );
  };

  return (
    <div className="flex min-h-[30rem] flex-1 flex-col">
      <div className="border-b px-6 max-sm:px-3 py-2 text-sm text-muted">
        Arrows point from a technology to what it makes possible. Drag from the dot on the right of
        one technology to another to say the second needs the first. Click an arrow to remove it.
      </div>
      <div ref={box} className="relative min-h-0 flex-1">
        <ReactFlow
          onInit={setFlow}
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          fitView
          fitViewOptions={{ padding: '4%', minZoom: 0.6, maxZoom: 1 }}
          minZoom={0.2}
          onNodeClick={(_e, n) => onSelect(n.id)}
          onConnect={(c) => c.source && c.target && addPrereq(c.source, c.target)}
          onEdgeClick={(_e, edge) => setRemoving({ from: edge.source, to: edge.target })}
          deleteKeyCode={null}
        >
          <Background gap={24} size={1} color="var(--wb-line)" />
          <Controls showInteractive={false} />
        </ReactFlow>
      </div>

      {/* The same tree as text, for keyboards and screen readers */}
      <section
        aria-label="Technologies and what they need"
        className="max-h-[12rem] overflow-y-auto border-t px-6 max-sm:px-3 py-3"
      >
        <ul className="columns-2 gap-8 text-sm">
          {[...techs]
            .sort(
              (a, b) =>
                (depths.get(a.id) ?? 0) - (depths.get(b.id) ?? 0) || a.name.localeCompare(b.name),
            )
            .map((t) => {
              const p = techData(t).prerequisites.filter((x) => byId.has(x));
              return (
                <li key={t.id} className="break-inside-avoid">
                  <button
                    type="button"
                    onClick={() => onSelect(t.id)}
                    className="font-medium hover:text-accent"
                  >
                    {t.name}
                  </button>
                  {p.length > 0 && (
                    <span className="text-muted"> needs {p.map(name).join(', ')}</span>
                  )}
                </li>
              );
            })}
        </ul>
      </section>

      <Dialog
        open={!!removing}
        onOpenChange={(o) => !o && setRemoving(null)}
        title="Remove this requirement?"
        width="w-[26rem]"
        footer={
          <>
            <Button variant="quiet" onClick={() => setRemoving(null)}>
              Keep it
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                if (!removing) return;
                const t = byId.get(removing.to);
                if (t)
                  update.mutate(
                    {
                      id: t.id,
                      fieldsPatch: {
                        prerequisites: techData(t).prerequisites.filter((p) => p !== removing.from),
                      },
                    },
                    { onError: toastError },
                  );
                setRemoving(null);
              }}
            >
              Remove
            </Button>
          </>
        }
      >
        {removing && (
          <p>
            {name(removing.to)} will no longer need {name(removing.from)}.
          </p>
        )}
      </Dialog>
    </div>
  );
}

// By era

function ByEra({
  techs,
  eras,
  selected,
  onSelect,
}: {
  techs: Entry[];
  eras: Era[];
  selected: string | null;
  onSelect: (id: string) => void;
}) {
  const known = new Set(eras.map((e) => e.id));
  const columns: { id: string; name: string; items: Entry[] }[] = [
    ...eras.map((e) => ({
      id: e.id,
      name: e.name,
      items: techs.filter((t) => techData(t).eraId === e.id),
    })),
    { id: 'none', name: 'No era', items: techs.filter((t) => !known.has(techData(t).eraId ?? '')) },
  ].filter((c) => c.id !== 'none' || c.items.length > 0);

  return (
    <div className="flex min-h-0 flex-1 gap-4 overflow-x-auto px-4 sm:px-8 py-6">
      {columns.map((c, i) => (
        <section key={c.id} aria-label={c.name} className="flex w-[13rem] shrink-0 flex-col">
          <h2 className="mb-2 text-lg">
            {c.id !== 'none' && <span className="mr-1.5 text-sm text-muted">{i + 1}.</span>}
            {c.name}
          </h2>
          <ul className="space-y-2">
            {c.items.length === 0 && <li className="text-sm text-muted">Nothing yet.</li>}
            {c.items
              .sort((a, b) => a.name.localeCompare(b.name))
              .map((t) => {
                const d = techData(t);
                return (
                  <li key={t.id}>
                    <button
                      type="button"
                      onClick={() => onSelect(t.id)}
                      className={cn(
                        'w-full rounded-card border bg-surface px-3 py-2 text-left hover:border-line-strong',
                        t.id === selected && 'border-accent bg-accent-soft',
                      )}
                    >
                      <div className="font-medium">{t.name}</div>
                      <div className="text-xs text-muted">
                        {[t.fields.category, d.status]
                          .filter((x) => typeof x === 'string')
                          .join(', ')}
                      </div>
                    </button>
                  </li>
                );
              })}
          </ul>
        </section>
      ))}
    </div>
  );
}

// Who has what

const HOLDER_TYPES = [
  'faction',
  'government',
  'species',
  'culture',
  'settlement',
  'place',
  'location',
  'organization',
  'character',
];

function Holders({
  techs,
  all,
  onSelect,
}: {
  techs: Entry[];
  all: Entry[];
  onSelect: (id: string) => void;
}) {
  const update = useCodexMutation(codexApi.updateEntry);
  const templates = useTemplates();
  const [extra, setExtra] = useState<string[]>([]);
  const depths = techDepths(techs);
  const byId = new Map(techs.map((t) => [t.id, t]));
  const holderIds = [...new Set([...techs.flatMap((t) => techData(t).heldBy), ...extra])].filter(
    (id) => all.some((e) => e.id === id),
  );
  const nameOf = (id: string) => all.find((e) => e.id === id)?.name ?? '?';
  const typeLabel = (type: string) => templates.data?.find((t) => t.type === type)?.label ?? type;
  const candidates = all
    .filter((e) => e.type !== TECHNOLOGY && !holderIds.includes(e.id))
    .sort(
      (a, b) =>
        (HOLDER_TYPES.indexOf(a.type) + 1 || 99) - (HOLDER_TYPES.indexOf(b.type) + 1 || 99) ||
        a.name.localeCompare(b.name),
    );
  const rows = [...techs].sort(
    (a, b) => (depths.get(a.id) ?? 0) - (depths.get(b.id) ?? 0) || a.name.localeCompare(b.name),
  );
  const toggle = (t: Entry, holder: string) => {
    const held = techData(t).heldBy;
    const next = held.includes(holder) ? held.filter((h) => h !== holder) : [...held, holder];
    update.mutate({ id: t.id, fieldsPatch: { heldBy: next } }, { onError: toastError });
  };

  return (
    <div className="px-4 sm:px-8 py-6">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <p className="mr-auto max-w-[40rem] text-muted">
          Which peoples, factions and places have each technology. A warning means they have it
          without something it needs.
        </p>
        <Select
          aria-label="Add a column"
          value=""
          onChange={(e) => e.target.value && setExtra((x) => [...x, e.target.value])}
          className="w-[16rem]"
        >
          <option value="">Add a column…</option>
          {candidates.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} ({typeLabel(c.type).toLowerCase()})
            </option>
          ))}
        </Select>
      </div>
      {holderIds.length === 0 ? (
        <p className="rounded-card border border-dashed p-6 text-center text-muted">
          Add a column for a people, faction or place to start marking who has what.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-card border bg-surface">
          <table className="text-sm">
            <thead className="border-b">
              <tr>
                <th
                  scope="col"
                  className="sticky left-0 bg-surface px-3 py-2 text-left font-medium text-muted"
                >
                  Technology
                </th>
                {holderIds.map((h) => (
                  <th
                    key={h}
                    scope="col"
                    className="min-w-[7.5rem] px-3 py-2 text-center font-medium"
                  >
                    {nameOf(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((t) => {
                const d = techData(t);
                return (
                  <tr key={t.id}>
                    <th
                      scope="row"
                      className="sticky left-0 bg-surface px-3 py-1.5 text-left font-normal"
                    >
                      <button
                        type="button"
                        onClick={() => onSelect(t.id)}
                        className="font-medium hover:text-accent"
                      >
                        {t.name}
                      </button>
                    </th>
                    {holderIds.map((h) => {
                      const on = d.heldBy.includes(h);
                      const missing = on
                        ? d.prerequisites.filter(
                            (p) => byId.has(p) && !techData(byId.get(p)!).heldBy.includes(h),
                          )
                        : [];
                      return (
                        <td key={h} className="px-3 py-1.5 text-center">
                          <button
                            type="button"
                            aria-pressed={on}
                            aria-label={`${nameOf(h)} has ${t.name}`}
                            title={
                              missing.length
                                ? `Missing ${missing.map((m) => byId.get(m)!.name).join(', ')}`
                                : undefined
                            }
                            onClick={() => toggle(t, h)}
                            className={cn(
                              'inline-flex size-7 items-center justify-center rounded-control border',
                              on
                                ? 'border-accent bg-accent text-on-accent'
                                : 'border-line hover:border-line-strong',
                            )}
                          >
                            {on &&
                              (missing.length ? (
                                <AlertTriangle className="size-3.5" />
                              ) : (
                                <Check className="size-3.5" />
                              ))}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// Eras

function ErasEditor({ eras: initial, techs }: { eras: Era[]; techs: Entry[] }) {
  const [eras, setEras] = useState(initial);
  const save = useSaveTechSettings();
  const commit = (next: Era[]) => {
    const clean = next.filter((e) => e.name.trim());
    setEras(next);
    save.mutate({ eras: clean }, { onError: toastError });
  };
  const edit = (id: string, patch: Partial<Era>) =>
    setEras((list) => list.map((e) => (e.id === id ? { ...e, ...patch } : e)));
  const move = (i: number, by: number) => {
    const next = [...eras];
    const [item] = next.splice(i, 1);
    next.splice(i + by, 0, item!);
    commit(next);
  };
  const used = (id: string) => techs.filter((t) => techData(t).eraId === id).length;

  return (
    <div className="mx-auto w-full max-w-[44rem] px-4 sm:px-8 py-6">
      <p className="mb-4 text-muted">
        The ages of your world, oldest first. The order matters: the consistency check uses it to
        catch technologies placed in an earlier era than the things they need.
      </p>
      <ol className="space-y-2">
        {eras.map((e, i) => (
          <li key={e.id} className="flex items-start gap-2 rounded-card border bg-surface p-3">
            <span className="w-6 pt-2 text-right text-sm text-muted">{i + 1}.</span>
            <div className="grid flex-1 grid-cols-[13rem_1fr] gap-2">
              <Input
                aria-label={`Era ${i + 1} name`}
                value={e.name}
                onChange={(ev) => edit(e.id, { name: ev.target.value })}
                onBlur={() => commit(eras)}
              />
              <Input
                aria-label={`Era ${i + 1} description`}
                placeholder="What defines it (optional)"
                value={e.description}
                onChange={(ev) => edit(e.id, { description: ev.target.value })}
                onBlur={() => commit(eras)}
              />
              {used(e.id) > 0 && (
                <span className="col-span-2 text-xs text-muted">
                  {used(e.id) === 1 ? '1 technology' : `${used(e.id)} technologies`}
                </span>
              )}
            </div>
            <div className="flex">
              <Button
                variant="quiet"
                size="icon-sm"
                aria-label={`Move ${e.name} earlier`}
                disabled={i === 0}
                onClick={() => move(i, -1)}
              >
                <ArrowUp className="size-3.5" />
              </Button>
              <Button
                variant="quiet"
                size="icon-sm"
                aria-label={`Move ${e.name} later`}
                disabled={i === eras.length - 1}
                onClick={() => move(i, 1)}
              >
                <ArrowDown className="size-3.5" />
              </Button>
              <Button
                variant="quiet"
                size="icon-sm"
                aria-label={`Delete ${e.name}`}
                onClick={() => commit(eras.filter((x) => x.id !== e.id))}
              >
                <Trash2 className="size-3.5" />
              </Button>
            </div>
          </li>
        ))}
      </ol>
      <Button
        variant="secondary"
        size="sm"
        className="mt-3"
        onClick={() =>
          commit([...eras, { id: crypto.randomUUID(), name: 'New era', description: '' }])
        }
      >
        <Plus className="size-3.5" /> Add an era
      </Button>
    </div>
  );
}

// Side panel

function TechPanel({
  tech,
  techs,
  eras,
  calendar,
  onSelect,
}: {
  tech: Entry;
  techs: Entry[];
  eras: Era[];
  calendar: CalendarDef | null;
  onSelect: (id: string) => void;
}) {
  const update = useCodexMutation(codexApi.updateEntry);
  const d = techData(tech);
  const patch = (fields: Record<string, unknown>) =>
    update.mutate({ id: tech.id, fieldsPatch: fields }, { onError: toastError });
  const byId = new Map(techs.map((t) => [t.id, t]));
  const prereqs = d.prerequisites.filter((p) => byId.has(p));
  const leadsTo = techs.filter((t) => techData(t).prerequisites.includes(tech.id));
  // Anything that already needs this technology can't also be one of its prerequisites.
  const options = techs
    .filter((t) => t.id !== tech.id && !prereqs.includes(t.id) && !needs(techs, t.id, tech.id))
    .sort((a, b) => a.name.localeCompare(b.name));

  return (
    <section aria-label="Place in the tree" className="space-y-4 border-b px-5 py-4">
      <FieldRow label="Era">
        {(id) => (
          <Select
            id={id}
            value={d.eraId ?? ''}
            onChange={(e) => patch({ era: e.target.value || null })}
          >
            <option value="">No era</option>
            {eras.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}
              </option>
            ))}
          </Select>
        )}
      </FieldRow>

      <div>
        <div className="mb-1.5 text-sm font-medium">Needs</div>
        {prereqs.length === 0 && (
          <p className="mb-2 text-sm text-muted">Nothing: it can be discovered from scratch.</p>
        )}
        <ul className="mb-2 flex flex-wrap gap-1.5">
          {prereqs.map((p) => (
            <li
              key={p}
              className="flex items-center gap-1 rounded-full border bg-surface py-0.5 pr-1 pl-2.5 text-sm"
            >
              <button type="button" onClick={() => onSelect(p)} className="hover:text-accent">
                {byId.get(p)!.name}
              </button>
              <button
                type="button"
                aria-label={`${tech.name} no longer needs ${byId.get(p)!.name}`}
                onClick={() => patch({ prerequisites: d.prerequisites.filter((x) => x !== p) })}
                className="rounded-full p-0.5 text-muted hover:text-ink"
              >
                <X className="size-3" />
              </button>
            </li>
          ))}
        </ul>
        {options.length > 0 && (
          <Select
            aria-label="Add a prerequisite"
            value=""
            onChange={(e) =>
              e.target.value && patch({ prerequisites: [...d.prerequisites, e.target.value] })
            }
          >
            <option value="">Add a prerequisite…</option>
            {options.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </Select>
        )}
      </div>

      {leadsTo.length > 0 && (
        <div>
          <div className="mb-1 text-sm font-medium">Makes possible</div>
          <p className="text-sm">
            {leadsTo.map((t, i) => (
              <span key={t.id}>
                {i > 0 && ', '}
                <button type="button" onClick={() => onSelect(t.id)} className="hover:text-accent">
                  {t.name}
                </button>
              </span>
            ))}
          </p>
        </div>
      )}

      <div>
        <div className="mb-1.5 text-sm font-medium">First discovered</div>
        {calendar ? (
          <div className="flex items-center gap-2">
            <DateInput
              label="First discovered"
              calendar={calendar}
              value={d.discovered}
              precision="year"
              onChange={(day) => patch({ discovered: day })}
            />
            {d.discovered !== null && (
              <Button variant="quiet" size="sm" onClick={() => patch({ discovered: null })}>
                Clear
              </Button>
            )}
          </div>
        ) : (
          <p className="text-sm text-muted">
            Add a calendar in the Timeline tool to date discoveries.
          </p>
        )}
      </div>
    </section>
  );
}

function NewTechDialog({
  open,
  onOpenChange,
  eras,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  eras: Era[];
  onCreated: (id: string) => void;
}) {
  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [era, setEra] = useState('');
  const create = useCodexMutation(codexApi.createEntry);
  const submit = () =>
    create.mutate(
      {
        type: TECHNOLOGY,
        name: name.trim(),
        fields: {
          category: category || null,
          era: era || null,
          status: 'Common',
          prerequisites: [],
        },
      },
      {
        onSuccess: (e) => {
          onOpenChange(false);
          setName('');
          onCreated(e.id);
        },
        onError: toastError,
      },
    );
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="New technology"
      width="w-[28rem]"
      footer={
        <>
          <Button variant="quiet" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button disabled={!name.trim() || create.isPending} onClick={submit}>
            Create technology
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
              placeholder="Clockwork"
              onChange={(e) => setName(e.target.value)}
            />
          )}
        </FieldRow>
        <div className="grid grid-cols-2 gap-3">
          <FieldRow label="Category">
            {(id) => (
              <Select id={id} value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="">Not set</option>
                {TECH_CATEGORIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </Select>
            )}
          </FieldRow>
          <FieldRow label="Era">
            {(id) => (
              <Select id={id} value={era} onChange={(e) => setEra(e.target.value)}>
                <option value="">Not set</option>
                {eras.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name}
                  </option>
                ))}
              </Select>
            )}
          </FieldRow>
        </div>
      </div>
    </Dialog>
  );
}
