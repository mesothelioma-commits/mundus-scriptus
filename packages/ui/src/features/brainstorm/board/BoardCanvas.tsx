import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  Background,
  ConnectionMode,
  Controls,
  Handle,
  NodeResizer,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Edge,
  type Node,
  type NodeChangeset,
  type NodeProps,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import {
  ArrowUpRight,
  PanelRight,
  BookMarked,
  Dices,
  Frame,
  Lightbulb,
  Palette,
  Sparkles,
  StickyNote,
  Trash2,
  UserRound,
} from 'lucide-react';
import {
  newPlanId,
  type BoardEdge,
  type BoardNode,
  type Brainstorm,
  type Entry,
  type EntryTemplate,
} from '@wb/core/shared';
import { assetUrl } from '@/lib/api';
import {
  codexApi,
  useBinder,
  useBrainstorms,
  useCodexMutation,
  useCreateBrainstorm,
  useEntries,
  useHiddenTypes,
  useTemplates,
  useUpdateBrainstorm,
} from '@/lib/queries';
import { useUi } from '@/app/store';
import { cn } from '@/lib/cn';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { FieldRow, Input } from '@/components/ui/Field';
import { Menu, MenuItem } from '@/components/ui/Menu';
import { Portrait } from '@/components/ui/Portrait';
import { toast, toastError } from '@/components/ui/Toast';
import { EntryPicker } from '@/components/EntryPicker';
import { NewEntryDialog } from '@/features/codex/CodexView';
import { AutoText } from '../AutoText';
import { Sparks } from './Sparks';
import { useLayout } from '@/lib/layout';

type FlowData = { node: BoardNode };
type FlowNode = Node<FlowData>;

interface BoardCtx {
  edit: (id: string, patch: Partial<BoardNode>) => void;
  entries: Entry[];
  templates: EntryTemplate[];
  openPromoted: (p: NonNullable<BoardNode['promoted']>) => void;
}
const Ctx = createContext<BoardCtx | null>(null);
const useBoard = () => useContext(Ctx)!;

const SIDES = [Position.Top, Position.Right, Position.Bottom, Position.Left];
const handles = SIDES.map((p) => (
  <Handle
    key={p}
    id={p}
    type="source"
    position={p}
    className="school-handle size-2.5! border-surface! bg-accent!"
  />
));

const firstLine = (text: string) => text.trim().split('\n')[0]!.trim().slice(0, 200);
const restOf = (text: string) => text.trim().split('\n').slice(1).join('\n').trim();

function PromotedBadge({ promoted }: { promoted?: BoardNode['promoted'] }) {
  const { openPromoted } = useBoard();
  if (!promoted) return null;
  const label = { entry: 'In the codex', scene: 'Scene idea', beat: 'Beat' }[promoted.kind];
  return (
    <button
      type="button"
      className="nodrag mt-1 inline-flex items-center gap-1 text-xs text-muted hover:text-ink"
      onClick={() => openPromoted(promoted)}
    >
      <ArrowUpRight className="size-3" /> {label}
    </button>
  );
}

function NoteNode({ id, data, selected }: NodeProps<FlowNode>) {
  const { edit } = useBoard();
  const n = data.node;
  return (
    <div
      className={cn(
        `note-c${n.color} note-wash w-[13rem] rounded-card p-2 shadow-pop`,
        selected && 'outline-2 outline-accent',
      )}
    >
      <AutoText
        aria-label="Note"
        placeholder="An idea…"
        className="nodrag nowheel min-h-[3rem] resize-none border-0 bg-transparent p-0 text-sm focus-visible:outline-none"
        value={n.text}
        onSave={(text) => edit(id, { text })}
      />
      <PromotedBadge promoted={n.promoted} />
      {handles}
    </div>
  );
}

function EntryNode({ data, selected }: NodeProps<FlowNode>) {
  const { entries, templates } = useBoard();
  const showInPanel = useUi((s) => s.showInPanel);
  const entry = entries.find((e) => e.id === data.node.entryId);
  const template = templates.find((t) => t.type === entry?.type);
  return (
    <div
      className={cn(
        'flex w-[13rem] items-center gap-2.5 rounded-card border bg-surface px-3 py-2 shadow-pop',
        selected && 'outline-2 outline-accent',
      )}
      onDoubleClick={() => entry && showInPanel(entry.id)}
      title="Double-click to show in the reference panel"
    >
      <Portrait
        shape={template?.shape ?? 'circle'}
        name={entry?.name ?? '?'}
        image={assetUrl(entry?.image)}
        size="2rem"
      />
      <div className="min-w-0">
        <div className="truncate font-heading text-md">{entry?.name ?? 'Deleted entry'}</div>
        <div className="truncate text-xs text-muted">{template?.label ?? ''}</div>
      </div>
      {handles}
    </div>
  );
}

function FrameNode({ id, data, selected }: NodeProps<FlowNode>) {
  const { edit } = useBoard();
  const n = data.node;
  return (
    <div className={`note-c${n.color} frame-wash h-full w-full rounded-panel p-2`}>
      <NodeResizer
        isVisible={selected}
        minWidth={160}
        minHeight={120}
        lineClassName="border-accent!"
        handleClassName="bg-accent! border-surface!"
        onResizeEnd={(_e, p) => edit(id, { x: p.x, y: p.y, w: p.width, h: p.height })}
      />
      <AutoText
        multiline={false}
        aria-label="Group name"
        placeholder="Group"
        className="nodrag h-7 w-2/3 border-0 bg-transparent px-1 font-heading text-md focus-visible:outline-none"
        value={n.text}
        onSave={(text) => edit(id, { text })}
      />
    </div>
  );
}

const nodeTypes = { note: NoteNode, entry: EntryNode, frame: FrameNode };

export function BoardCanvas(props: { board: Brainstorm<'board'>; toolbar: ReactNode }) {
  return (
    <ReactFlowProvider>
      <Canvas {...props} />
    </ReactFlowProvider>
  );
}

function Canvas({ board, toolbar }: { board: Brainstorm<'board'>; toolbar: ReactNode }) {
  const update = useUpdateBrainstorm('board');
  const createBrainstorm = useCreateBrainstorm();
  const updatePlan = useUpdateBrainstorm('structure');
  const plans = useBrainstorms('structure').data ?? [];
  const books = useBinder().data ?? [];
  const entries = useEntries().data ?? [];
  const templates = useTemplates().data ?? [];
  const hidden = useHiddenTypes();
  const updateEntry = useCodexMutation(codexApi.updateEntry);
  const { openEntry, openBrainstorm, brainstormBookId } = useUi();
  const rf = useReactFlow();
  const wrap = useRef<HTMLDivElement>(null);

  const [nodes, setNodes] = useState<BoardNode[]>(board.data.nodes);
  const [edges, setEdges] = useState<BoardEdge[]>(board.data.edges);
  const [selected, setSelected] = useState<string | null>(null);
  const [sparks, setSparks] = useState(false);
  const touch = useLayout().touch;
  const showInPanel = useUi((s) => s.showInPanel);
  const [promoting, setPromoting] = useState<BoardNode | null>(null);
  const [editingEdge, setEditingEdge] = useState<BoardEdge | null>(null);

  const saveNodes = (next: BoardNode[]) => {
    latest.current = next;
    setNodes(next);
    update.mutate({ id: board.id, dataPatch: { nodes: next } }, { onError: toastError });
  };
  const saveEdges = (next: BoardEdge[]) => {
    setEdges(next);
    update.mutate({ id: board.id, dataPatch: { edges: next } }, { onError: toastError });
  };
  // Node edits come from inside nodes; read the latest list rather than a stale render's.
  const latest = useRef(nodes);
  useEffect(() => {
    latest.current = nodes;
  });
  const edit = (id: string, patch: Partial<BoardNode>) =>
    saveNodes(latest.current.map((n) => (n.id === id ? { ...n, ...patch } : n)));

  /**
   * A free spot near the middle of the screen: positions are tried in rings around the
   * centre until one doesn't overlap anything already on the board.
   */
  const freeSpot = (w: number, h: number) => {
    const r = wrap.current?.getBoundingClientRect();
    const c = rf.screenToFlowPosition({
      x: (r?.left ?? 0) + (r?.width ?? 600) / 2,
      y: (r?.top ?? 0) + (r?.height ?? 400) / 2,
    });
    const boxes = latest.current.map((n) => ({
      x: n.x,
      y: n.y,
      w: n.type === 'frame' ? (n.w ?? 360) : 208,
      h: n.type === 'frame' ? (n.h ?? 240) : 96,
    }));
    const gap = 16;
    const free = (x: number, y: number) =>
      boxes.every(
        (b) =>
          x + w + gap <= b.x || b.x + b.w + gap <= x || y + h + gap <= b.y || b.y + b.h + gap <= y,
      );
    const stepX = w + gap;
    const stepY = h + gap;
    for (let ring = 0; ring < 12; ring++) {
      for (let dy = -ring; dy <= ring; dy++) {
        for (let dx = -ring; dx <= ring; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== ring) continue;
          const x = Math.round(c.x - w / 2 + dx * stepX);
          const y = Math.round(c.y - h / 2 + dy * stepY);
          if (free(x, y)) return { x, y };
        }
      }
    }
    return { x: Math.round(c.x - w / 2), y: Math.round(c.y - h / 2) };
  };
  const add = (n: Omit<BoardNode, 'id' | 'x' | 'y'> & Partial<Pick<BoardNode, 'x' | 'y'>>) => {
    const spot = n.type === 'frame' ? freeSpot(360, 240) : freeSpot(208, 96);
    const node: BoardNode = { id: newPlanId(), ...spot, ...n };
    saveNodes(node.type === 'frame' ? [node, ...latest.current] : [...latest.current, node]);
    setSelected(node.id);
    return node;
  };

  const flowNodes: FlowNode[] = useMemo(
    () =>
      nodes.map((n) => ({
        id: n.id,
        type: n.type,
        position: { x: n.x, y: n.y },
        data: { node: n },
        selected: n.id === selected,
        zIndex: n.type === 'frame' ? -1 : 0,
        ...(n.type === 'frame' ? { style: { width: n.w ?? 360, height: n.h ?? 240 } } : {}),
      })),
    [nodes, selected],
  );
  const flowEdges: Edge[] = edges.map((e) => ({
    id: e.id,
    source: e.source,
    target: e.target,
    label: e.label || undefined,
    style: { stroke: 'var(--wb-line-strong)', strokeWidth: 1.5 },
  }));

  const onNodesChange = (changes: NodeChangeset<FlowNode>) => {
    let moved = false;
    let next = nodes;
    for (const c of changes) {
      if (c.type === 'select') {
        if (c.selected) setSelected(c.id);
        else setSelected((s) => (s === c.id ? null : s));
      } else if (c.type === 'position' && c.position) {
        const { x, y } = c.position;
        next = next.map((n) => (n.id === c.id ? { ...n, x: Math.round(x), y: Math.round(y) } : n));
        moved = true;
      } else if (c.type === 'dimensions' && c.resizing && c.dimensions) {
        const { width, height } = c.dimensions;
        next = next.map((n) =>
          n.id === c.id && n.type === 'frame' ? { ...n, w: width, h: height } : n,
        );
        moved = true;
      }
    }
    if (moved) setNodes(next);
  };

  const current = nodes.find((n) => n.id === selected);

  // Promoting a note into the world
  const toScene = (n: BoardNode) =>
    createBrainstorm.mutate(
      {
        kind: 'scene',
        title: firstLine(n.text) || 'Scene idea',
        data: { notes: restOf(n.text) || n.text.trim() },
      },
      {
        onSuccess: (card) => {
          edit(n.id, { promoted: { kind: 'scene', id: card.id } });
          toast('Added to scene ideas');
        },
        onError: toastError,
      },
    );
  const toBeat = (n: BoardNode) => {
    const book = books.find((b) => b.id === brainstormBookId) ?? books[0];
    if (!book) return;
    const beat = {
      id: newPlanId(),
      name: firstLine(n.text) || 'New beat',
      guidance: '',
      position: null,
      notes: restOf(n.text),
      chapterIds: [],
    };
    const plan = plans.find((p) => p.subjectId === book.id);
    const done = () => {
      edit(n.id, { promoted: { kind: 'beat', id: beat.id } });
      toast(`Added as a beat in ${book.title}`);
    };
    if (plan)
      updatePlan.mutate(
        { id: plan.id, dataPatch: { beats: [...plan.data.beats, beat] } },
        { onSuccess: done, onError: toastError },
      );
    else
      createBrainstorm.mutate(
        { kind: 'structure', subjectId: book.id, data: { beats: [beat] } },
        { onSuccess: done, onError: toastError },
      );
  };

  const ctx: BoardCtx = {
    edit,
    entries,
    templates,
    openPromoted: (p) => {
      if (p.kind === 'entry') openEntry(p.id);
      else openBrainstorm(p.kind === 'scene' ? 'scenes' : 'structure');
    },
  };

  return (
    <Ctx.Provider value={ctx}>
      <div className="flex flex-wrap items-center gap-2 border-b bg-surface px-4 py-2 max-sm:gap-1 max-sm:px-2">
        {toolbar}
        <span aria-hidden className="mx-1 h-5 w-px bg-line" />
        <Button variant="quiet" size="sm" onClick={() => add({ type: 'note', text: '', color: 1 })}>
          <StickyNote className="size-4" /> Note
        </Button>
        <EntryPicker
          onPick={(e) => add({ type: 'entry', entryId: e.id, text: '', color: 1 })}
          trigger={
            <Button variant="quiet" size="sm">
              <UserRound className="size-4" /> From the codex
            </Button>
          }
        />
        <Button
          variant="quiet"
          size="sm"
          onClick={() => add({ type: 'frame', text: '', color: 4 })}
        >
          <Frame className="size-4" /> Group
        </Button>
        <Button
          variant={sparks ? 'secondary' : 'quiet'}
          size="sm"
          aria-pressed={sparks}
          onClick={() => setSparks(!sparks)}
        >
          <Dices className="size-4" /> Sparks
        </Button>
        {current && (
          <div
            className="ml-auto flex items-center gap-1"
            role="toolbar"
            aria-label="Selected item"
          >
            {current.type === 'entry' && current.entryId && (
              // Same as double-clicking the card, for touch screens.
              <Button variant="quiet" size="sm" onClick={() => showInPanel(current.entryId!)}>
                <PanelRight className="size-4" /> Show entry
              </Button>
            )}
            {current.type !== 'entry' && (
              <Button
                variant="quiet"
                size="sm"
                onClick={() =>
                  edit(current.id, { color: ((current.color % 6) + 1) as BoardNode['color'] })
                }
              >
                <Palette className="size-4" /> Color
              </Button>
            )}
            {current.type === 'note' && current.text.trim() && (
              <Menu
                align="end"
                trigger={
                  <Button variant="quiet" size="sm">
                    <ArrowUpRight className="size-4" /> Make into…
                  </Button>
                }
              >
                <MenuItem
                  icon={<BookMarked className="size-4" />}
                  onSelect={() => setPromoting(current)}
                >
                  A codex entry…
                </MenuItem>
                <MenuItem icon={<Lightbulb className="size-4" />} onSelect={() => toScene(current)}>
                  A scene idea
                </MenuItem>
                {books.length > 0 && (
                  <MenuItem icon={<Sparkles className="size-4" />} onSelect={() => toBeat(current)}>
                    A beat in the structure
                  </MenuItem>
                )}
              </Menu>
            )}
            <Button
              variant="quiet"
              size="sm"
              onClick={() => {
                saveNodes(nodes.filter((n) => n.id !== current.id));
                const kept = edges.filter(
                  (e) => e.source !== current.id && e.target !== current.id,
                );
                if (kept.length !== edges.length) saveEdges(kept);
                setSelected(null);
              }}
            >
              <Trash2 className="size-4" /> Delete
            </Button>
          </div>
        )}
      </div>

      <div className="flex min-h-0 flex-1">
        <div
          ref={wrap}
          className="schools-graph relative min-h-0 flex-1"
          onDoubleClick={(e) => {
            if (!(e.target as HTMLElement).classList.contains('react-flow__pane')) return;
            const p = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY });
            add({
              type: 'note',
              text: '',
              color: 1,
              x: Math.round(p.x - 100),
              y: Math.round(p.y - 30),
            });
          }}
        >
          {nodes.length === 0 && (
            <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center p-8 text-center text-muted">
              {touch
                ? 'Tap Note to add one, or bring in someone from the codex.'
                : 'Double-click anywhere to add a note, or bring in someone from the codex.'}
            </div>
          )}
          <ReactFlow
            nodes={flowNodes}
            edges={flowEdges}
            nodeTypes={nodeTypes}
            connectionMode={ConnectionMode.Loose}
            onNodesChange={onNodesChange}
            onNodeDragStop={() => saveNodes(latest.current)}
            onConnect={(c) =>
              c.source !== c.target &&
              saveEdges([
                ...edges,
                { id: newPlanId(), source: c.source, target: c.target, label: '' },
              ])
            }
            onEdgeClick={(_e, edge) => setEditingEdge(edges.find((x) => x.id === edge.id) ?? null)}
            onPaneClick={() => setSelected(null)}
            zoomOnDoubleClick={false}
            deleteKeyCode={null}
            fitView={nodes.length > 0}
            fitViewOptions={{ padding: '8%', maxZoom: 1 }}
            minZoom={0.2}
          >
            <Background gap={24} size={1} color="var(--wb-line)" />
            <Controls showInteractive={false} />
          </ReactFlow>
        </div>
        {sparks && (
          <Sparks
            onClose={() => setSparks(false)}
            onKeep={(text) => add({ type: 'note', text, color: 2 })}
          />
        )}
      </div>

      <NewEntryDialog
        open={!!promoting}
        onOpenChange={(o) => !o && setPromoting(null)}
        templates={templates.filter((t) => !hidden.has(t.type))}
        defaultType={
          templates.find((t) => t.type === 'character')?.type ?? templates[0]?.type ?? ''
        }
        defaultName={promoting ? firstLine(promoting.text) : ''}
        onCreated={(entry) => {
          const n = promoting;
          setPromoting(null);
          if (!n) return;
          const summary = restOf(n.text);
          if (summary) updateEntry.mutate({ id: entry.id, summary }, { onError: toastError });
          edit(n.id, { promoted: { kind: 'entry', id: entry.id } });
          toast(`${entry.name} added to the codex`);
        }}
      />

      <Dialog
        open={!!editingEdge}
        onOpenChange={(o) => !o && setEditingEdge(null)}
        title="Connection"
        footer={
          <>
            <Button
              variant="danger"
              onClick={() => {
                if (editingEdge) saveEdges(edges.filter((e) => e.id !== editingEdge.id));
                setEditingEdge(null);
              }}
            >
              Delete line
            </Button>
            <Button
              onClick={() => {
                if (editingEdge)
                  saveEdges(edges.map((e) => (e.id === editingEdge.id ? editingEdge : e)));
                setEditingEdge(null);
              }}
            >
              Save
            </Button>
          </>
        }
      >
        <FieldRow label="Label" help="Optional: how these two ideas connect.">
          {(id) => (
            <Input
              id={id}
              autoFocus
              value={editingEdge?.label ?? ''}
              onChange={(e) =>
                editingEdge && setEditingEdge({ ...editingEdge, label: e.target.value })
              }
            />
          )}
        </FieldRow>
      </Dialog>
    </Ctx.Provider>
  );
}
