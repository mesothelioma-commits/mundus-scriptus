import { useState } from 'react';
import {
  Background,
  Controls,
  Handle,
  MarkerType,
  Position,
  ReactFlow,
  ConnectionMode,
  type Connection,
  type Edge,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { Plus } from 'lucide-react';
import {
  MAGIC_SCHOOL,
  SCHOOL_LINKS,
  type Entry,
  type MagicSystemDetail,
  type SchoolLink,
} from '@wb/core/shared';
import { codexApi, useCodexMutation } from '@/lib/queries';
import { cn } from '@/lib/cn';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { FieldRow, Input, Select } from '@/components/ui/Field';
import { Portrait } from '@/components/ui/Portrait';
import { toastError } from '@/components/ui/Toast';
import type { Draft } from './SystemWorkspace';

type Layout = Record<string, { x: number; y: number }>;

const LINK_STYLE: Record<SchoolLink, { stroke: string; dash?: string; arrow: boolean }> = {
  opposes: { stroke: 'var(--wb-danger)', dash: '6 4', arrow: false },
  complements: { stroke: 'var(--wb-accent)', arrow: false },
  requires: { stroke: 'var(--wb-ink)', arrow: true },
  'grew out of': { stroke: 'var(--wb-muted)', dash: '2 4', arrow: true },
};

/** Spread schools in a circle when they have no saved position. */
function autoLayout(schools: Entry[], saved: Layout): Layout {
  const out: Layout = {};
  const r = Math.max(160, schools.length * 45);
  schools.forEach((s, i) => {
    const a = (i / Math.max(1, schools.length)) * Math.PI * 2 - Math.PI / 2;
    out[s.id] = saved[s.id] ?? { x: Math.round(Math.cos(a) * r), y: Math.round(Math.sin(a) * r) };
  });
  return out;
}

type SchoolNodeData = { name: string; domain: string; abilities: number; selected: boolean };

function SchoolNode({ data }: NodeProps<Node<SchoolNodeData>>) {
  return (
    <div
      className={cn(
        'flex w-[12rem] items-center gap-2.5 rounded-card border bg-surface px-3 py-2 shadow-pop',
        data.selected && 'border-accent outline-2 outline-accent',
      )}
    >
      <Portrait shape="hexagon" name={data.name} size="2rem" />
      <div className="min-w-0">
        <div className="truncate font-heading text-md">{data.name}</div>
        <div className="truncate text-xs text-muted">
          {data.domain ? `${data.domain}, ` : ''}
          {data.abilities === 1 ? '1 ability' : `${data.abilities} abilities`}
        </div>
      </div>
      {SIDES.map((side) => (
        <Handle
          key={side}
          id={side}
          type="source"
          position={SIDE_POS[side]}
          className="school-handle size-2.5! border-surface! bg-accent!"
        />
      ))}
    </div>
  );
}

const nodeTypes = { school: SchoolNode };

const SIDES = ['top', 'right', 'bottom', 'left'] as const;
type Side = (typeof SIDES)[number];
const SIDE_POS: Record<Side, Position> = {
  top: Position.Top,
  right: Position.Right,
  bottom: Position.Bottom,
  left: Position.Left,
};
const NODE_W = 192;
const NODE_H = 56;

/** Connect two schools through the sides that face each other. */
export function facingSides(
  a: { x: number; y: number },
  b: { x: number; y: number },
): [Side, Side] {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  if (Math.abs(dx) >= Math.abs(dy) * 1.5) return dx >= 0 ? ['right', 'left'] : ['left', 'right'];
  return dy >= 0 ? ['bottom', 'top'] : ['top', 'bottom'];
}

export function SchoolsTab({
  detail,
  draft,
  selected,
  onSelect,
}: {
  detail: MagicSystemDetail;
  draft: Draft;
  selected: string | null;
  onSelect: (id: string) => void;
}) {
  const saved = (draft.draft.fields.layout ?? {}) as Layout;
  const [positions, setPositions] = useState<Layout>(() => autoLayout(detail.schools, saved));
  const [pending, setPending] = useState<Connection | null>(null);
  const [editing, setEditing] = useState<{
    id: string;
    label: string;
    from: string;
    to: string;
  } | null>(null);
  const [adding, setAdding] = useState(false);
  const createRel = useCodexMutation(codexApi.createRelation);
  const deleteRel = useCodexMutation(codexApi.deleteRelation);

  const name = (id: string) => detail.schools.find((s) => s.id === id)?.name ?? '?';
  const layout = { ...autoLayout(detail.schools, saved), ...positions };

  const nodes: Node<SchoolNodeData>[] = detail.schools.map((s) => ({
    id: s.id,
    type: 'school',
    position: layout[s.id]!,
    data: {
      name: s.name,
      domain: typeof s.fields.domain === 'string' ? s.fields.domain : '',
      abilities: detail.abilities.filter((a) => a.parentId === s.id).length,
      selected: s.id === selected,
    },
  }));

  const center = (id: string) => ({ x: layout[id]!.x + NODE_W / 2, y: layout[id]!.y + NODE_H / 2 });
  const handles = (from: string, to: string) => {
    if (!layout[from] || !layout[to]) return {};
    const [sourceHandle, targetHandle] = facingSides(center(from), center(to));
    return { sourceHandle, targetHandle };
  };

  const edges: Edge[] = (() => {
    const parentEdges: Edge[] = detail.schools
      .filter((s) => s.parentId && detail.schools.some((p) => p.id === s.parentId))
      .map((s) => ({
        id: `parent-${s.id}`,
        source: s.parentId!,
        target: s.id,
        ...handles(s.parentId!, s.id),
        label: 'branch',
        style: { stroke: 'var(--wb-line-strong)', strokeWidth: 2 },
        markerEnd: { type: MarkerType.ArrowClosed, color: 'var(--wb-line-strong)' },
        selectable: false,
      }));
    const linkEdges: Edge[] = detail.links.map((l) => {
      const st = LINK_STYLE[l.label as SchoolLink] ?? { stroke: 'var(--wb-muted)', arrow: true };
      return {
        id: l.id,
        source: l.fromId,
        target: l.toId,
        ...handles(l.fromId, l.toId),
        label: l.label,
        data: { relation: true },
        style: { stroke: st.stroke, strokeWidth: 2, strokeDasharray: st.dash },
        markerEnd: st.arrow ? { type: MarkerType.ArrowClosed, color: st.stroke } : undefined,
      };
    });
    return [...parentEdges, ...linkEdges];
  })();

  return (
    <div className="flex h-full min-h-[32rem] flex-col">
      <div className="flex items-center gap-3 border-b px-6 max-sm:px-3 py-2 text-sm">
        <Button size="sm" onClick={() => setAdding(true)}>
          <Plus className="size-3.5" /> Add school
        </Button>
        <span className="text-muted">
          Hover a school and drag from one of its dots to another school to say how they relate.
          Click a line to change it.
        </span>
      </div>

      <div className="schools-graph relative min-h-0 flex-1">
        {detail.schools.length === 0 ? (
          <div className="flex h-full items-center justify-center text-muted">
            Add a school to start mapping this system.
          </div>
        ) : (
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            connectionMode={ConnectionMode.Loose}
            fitView
            fitViewOptions={{ padding: 0.3 }}
            onNodesChange={(changes) => {
              for (const c of changes) {
                if (c.type === 'position' && c.position) {
                  const pos = c.position;
                  setPositions((p) => ({
                    ...p,
                    [c.id]: { x: Math.round(pos.x), y: Math.round(pos.y) },
                  }));
                }
              }
            }}
            onNodeDragStop={(_e, node) =>
              draft.setField('layout', {
                ...saved,
                ...positions,
                [node.id]: { x: Math.round(node.position.x), y: Math.round(node.position.y) },
              })
            }
            onNodeClick={(_e, node) => onSelect(node.id)}
            onConnect={(c) => c.source !== c.target && setPending(c)}
            onEdgeClick={(_e, edge) => {
              if (edge.data?.relation)
                setEditing({
                  id: edge.id,
                  label: String(edge.label),
                  from: edge.source,
                  to: edge.target,
                });
            }}
            deleteKeyCode={null}
          >
            <Background gap={24} size={1} color="var(--wb-line)" />
            <Controls showInteractive={false} />
          </ReactFlow>
        )}
      </div>

      {/* The same information as a list, for keyboards and screen readers */}
      <section
        className="max-h-[14rem] overflow-y-auto border-t px-6 max-sm:px-3 py-3"
        aria-label="Schools and relationships"
      >
        <div className="grid grid-cols-2 gap-6 text-sm">
          <ul>
            {detail.schools.map((s) => (
              <li key={s.id}>
                <button type="button" onClick={() => onSelect(s.id)} className="hover:text-accent">
                  {s.name}
                </button>
                {s.parentId && s.parentId !== detail.system.id && (
                  <span className="text-muted"> (branch of {name(s.parentId)})</span>
                )}
              </li>
            ))}
          </ul>
          <ul>
            {detail.links.length === 0 && (
              <li className="text-muted">No relationships between schools yet.</li>
            )}
            {detail.links.map((l) => (
              <li key={l.id}>
                {name(l.fromId)} <span className="text-muted">{l.label}</span> {name(l.toId)}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <LinkDialog
        title={pending ? `How does ${name(pending.source)} relate to ${name(pending.target)}?` : ''}
        open={!!pending}
        onClose={() => setPending(null)}
        onSave={(label) => {
          if (!pending) return;
          createRel.mutate(
            { fromId: pending.source, toId: pending.target, label },
            { onSuccess: () => setPending(null), onError: toastError },
          );
        }}
      />
      <LinkDialog
        title={editing ? `${name(editing.from)} and ${name(editing.to)}` : ''}
        open={!!editing}
        initial={editing?.label}
        onClose={() => setEditing(null)}
        onDelete={() =>
          editing &&
          deleteRel.mutate(editing.id, { onSuccess: () => setEditing(null), onError: toastError })
        }
        onSave={async (label) => {
          if (!editing) return;
          try {
            await deleteRel.mutateAsync(editing.id);
            await createRel.mutateAsync({ fromId: editing.from, toId: editing.to, label });
            setEditing(null);
          } catch (e) {
            toastError(e);
          }
        }}
      />
      <AddSchoolDialog
        open={adding}
        onOpenChange={setAdding}
        detail={detail}
        onCreated={onSelect}
      />
    </div>
  );
}

function LinkDialog({
  title,
  open,
  initial,
  onClose,
  onSave,
  onDelete,
}: {
  title: string;
  open: boolean;
  initial?: string;
  onClose: () => void;
  onSave: (label: string) => void;
  onDelete?: () => void;
}) {
  const [label, setLabel] = useState<string>(initial ?? 'opposes');
  const [wasOpen, setWasOpen] = useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setLabel(initial ?? 'opposes');
  }
  const preset = (SCHOOL_LINKS as readonly string[]).includes(label);
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title={title}
      width="w-[28rem]"
      footer={
        <>
          {onDelete && (
            <Button variant="danger" className="mr-auto" onClick={onDelete}>
              Remove relationship
            </Button>
          )}
          <Button variant="quiet" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={!label.trim()} onClick={() => onSave(label.trim())}>
            Save relationship
          </Button>
        </>
      }
    >
      <div className="grid gap-2">
        {SCHOOL_LINKS.map((l) => (
          <label
            key={l}
            className={cn(
              'flex cursor-pointer items-center gap-3 rounded-control border px-3 py-2',
              label === l && 'border-accent bg-accent-soft',
            )}
          >
            <input type="radio" name="link" checked={label === l} onChange={() => setLabel(l)} />
            <svg width="36" height="8" aria-hidden>
              <line
                x1="0"
                y1="4"
                x2="36"
                y2="4"
                stroke={LINK_STYLE[l].stroke}
                strokeWidth="2"
                strokeDasharray={LINK_STYLE[l].dash}
              />
            </svg>
            {l}
          </label>
        ))}
        <FieldRow label="Or describe it yourself" className="mt-2">
          {(id) => (
            <Input
              id={id}
              value={preset ? '' : label}
              placeholder="e.g. is a heresy of"
              onChange={(e) => setLabel(e.target.value || 'opposes')}
            />
          )}
        </FieldRow>
      </div>
    </Dialog>
  );
}

function AddSchoolDialog({
  open,
  onOpenChange,
  detail,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  detail: MagicSystemDetail;
  onCreated: (id: string) => void;
}) {
  const [name, setName] = useState('');
  const [parent, setParent] = useState(detail.system.id);
  const create = useCodexMutation(codexApi.createEntry);
  const submit = () =>
    create.mutate(
      { type: MAGIC_SCHOOL, name: name.trim(), parentId: parent },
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
      title="Add a school"
      width="w-[26rem]"
      footer={
        <>
          <Button variant="quiet" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button disabled={!name.trim() || create.isPending} onClick={submit}>
            Add school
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
        <FieldRow
          label="Part of"
          help="Make it a branch of an existing school, or a school of its own."
        >
          {(id) => (
            <Select id={id} value={parent} onChange={(e) => setParent(e.target.value)}>
              <option value={detail.system.id}>{detail.system.name} (its own school)</option>
              {detail.schools.map((s) => (
                <option key={s.id} value={s.id}>
                  A branch of {s.name}
                </option>
              ))}
            </Select>
          )}
        </FieldRow>
      </div>
    </Dialog>
  );
}
