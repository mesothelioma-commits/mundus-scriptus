import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { TREE_SIZE, layoutFamily, type Entry, type FamilyGraph } from '@wb/core/shared';
import { assetUrl } from '@/lib/api';
import { cn } from '@/lib/cn';
import { Button } from '@/components/ui/Button';
import { Portrait } from '@/components/ui/Portrait';
import { usePinchZoom } from '@/lib/usePinchZoom';

const PAD = 40;

/**
 * One family drawn as a tree: generations top to bottom, partners joined by a line (broken
 * once the partnership has ended), and children hanging from their parents' line.
 */
export function FamilyTree({
  graph,
  people,
  selected,
  onSelect,
}: {
  graph: FamilyGraph;
  people: string[];
  selected: string | null;
  onSelect: (id: string) => void;
}) {
  const layout = useMemo(() => layoutFamily(graph, people), [graph, people]);
  const { cardW, cardH } = TREE_SIZE;
  const box = useRef<HTMLDivElement>(null);
  // Until the writer zooms, the whole family fits the window (never larger than actual size).
  const [manual, setManual] = useState<number | null>(null);
  const [fit, setFit] = useState(1);
  const zoom = manual ?? fit;
  const setZoom = (f: (z: number) => number) => setManual(f(zoom));
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      const w = layout.width + PAD * 2;
      const h = layout.height + PAD * 2;
      setFit(Math.max(0.4, Math.min(1, el.clientWidth / w, el.clientHeight / h)));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [layout]);
  // Two fingers pinch to zoom on touch screens.
  usePinchZoom(box, (f) => setManual((m) => Math.min(1.6, Math.max(0.4, (m ?? fit) * f))));
  const at = new Map(layout.nodes.map((n) => [n.id, n]));
  const W = layout.width + PAD * 2;
  const H = layout.height + PAD * 2;
  const cx = (id: string) => at.get(id)!.x + PAD + cardW / 2;
  const top = (id: string) => at.get(id)!.y + PAD;
  const mid = (id: string) => top(id) + cardH / 2;

  // Lines: partners side to side; from the couple (or lone parent) down to a bar, then down to
  // each child.
  const lines: { d: string; dashed?: boolean; key: string }[] = [];
  const coupleLine = (a: string, b: string, ended: boolean, key: string) => {
    const [l, r] = cx(a) < cx(b) ? [a, b] : [b, a];
    lines.push({
      key,
      dashed: ended,
      d: `M ${cx(l) + cardW / 2} ${mid(l)} H ${cx(r) - cardW / 2}`,
    });
  };
  for (const c of layout.couples) coupleLine(c.a, c.b, c.ended, `c-${c.a}-${c.b}`);
  for (const u of layout.unions) {
    let fromX: number;
    let fromY: number;
    if (u.parents.length === 2) {
      const [a, b] = u.parents as [string, string];
      if (u.partnered) coupleLine(a, b, u.ended, `p-${u.id}`);
      fromX = (cx(a) + cx(b)) / 2;
      fromY = u.partnered ? mid(a) : top(a) + cardH;
      if (!u.partnered) {
        // Parents who were never partners: a bracket under both.
        const y = top(a) + cardH + 10;
        lines.push({
          key: `b-${u.id}`,
          d: `M ${cx(a)} ${top(a) + cardH} V ${y} H ${cx(b)} V ${top(b) + cardH}`,
          dashed: true,
        });
        fromY = y;
      }
    } else {
      fromX = cx(u.parents[0]!);
      fromY = top(u.parents[0]!) + cardH;
    }
    const childTop = Math.min(...u.children.map(top));
    const barY = childTop - 22;
    const xs = u.children.map(cx);
    lines.push({
      key: `u-${u.id}`,
      d: `M ${fromX} ${fromY} V ${barY} M ${Math.min(fromX, ...xs)} ${barY} H ${Math.max(fromX, ...xs)} ${u.children
        .map((c) => `M ${cx(c)} ${barY} V ${top(c)}`)
        .join(' ')}`,
    });
  }

  return (
    <div className="relative h-full min-h-0">
      <div className="absolute top-3 right-3 z-10 flex gap-1 rounded-control border bg-raised p-0.5 shadow-pop">
        <Button
          variant="quiet"
          size="icon-sm"
          aria-label="Zoom out"
          onClick={() => setZoom((z) => Math.max(0.4, z - 0.15))}
        >
          <Minus className="size-3.5" />
        </Button>
        <button
          type="button"
          className="w-12 text-xs text-muted tabular-nums"
          onClick={() => setManual(manual === null ? 1 : null)}
          title={manual === null ? 'Actual size' : 'Fit the whole family'}
        >
          {Math.round(zoom * 100)}%
        </button>
        <Button
          variant="quiet"
          size="icon-sm"
          aria-label="Zoom in"
          onClick={() => setZoom((z) => Math.min(1.6, z + 0.15))}
        >
          <Plus className="size-3.5" />
        </Button>
      </div>
      <div
        ref={box}
        data-pan-zoom
        className="h-full overflow-auto"
        role="tree"
        aria-label="Family tree"
      >
        <div style={{ width: W * zoom, height: H * zoom }} className="mx-auto">
          <div
            className="relative origin-top-left"
            style={{ width: W, height: H, transform: `scale(${zoom})` }}
          >
            <svg width={W} height={H} className="absolute inset-0 text-line-strong" aria-hidden>
              {lines.map((l) => (
                <path
                  key={l.key}
                  d={l.d}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.5}
                  strokeDasharray={l.dashed ? '5 4' : undefined}
                />
              ))}
            </svg>
            {layout.nodes.map((n) => {
              const e = graph.byId.get(n.id)!;
              return (
                <PersonCard
                  key={n.id}
                  entry={e}
                  selected={n.id === selected}
                  onClick={() => onSelect(n.id)}
                  style={{ left: n.x + PAD, top: n.y + PAD, width: cardW, height: cardH }}
                />
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

function PersonCard({
  entry,
  selected,
  onClick,
  style,
}: {
  entry: Entry;
  selected: boolean;
  onClick: () => void;
  style: React.CSSProperties;
}) {
  const sub = [entry.fields.age, entry.fields.occupation, entry.fields.role].find(
    (v) => typeof v === 'string' && v.trim(),
  ) as string | undefined;
  return (
    <button
      type="button"
      role="treeitem"
      aria-selected={selected}
      onClick={onClick}
      style={style}
      className={cn(
        'absolute flex items-center gap-2.5 rounded-card border bg-surface px-2.5 text-left shadow-pop transition-colors hover:border-line-strong',
        selected && 'border-accent outline-2 outline-accent',
      )}
    >
      <Portrait shape="circle" name={entry.name} image={assetUrl(entry.image)} size="2.25rem" />
      <span className="min-w-0">
        <span className="block truncate text-sm font-medium">{entry.name}</span>
        {sub && <span className="block truncate text-xs text-muted">{sub}</span>}
      </span>
    </button>
  );
}
