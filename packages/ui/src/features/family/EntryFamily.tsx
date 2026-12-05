import { useMemo, type ReactNode } from 'react';
import { FamilyGraph, type Entry } from '@wb/core/shared';
import { useEntries } from '@/lib/queries';
import { useUi } from '@/app/store';

/** On an entry page: parents, partners, children and siblings, with a way into the tree. */
export function EntryFamily({
  entry,
  Section,
}: {
  entry: Entry;
  Section: (p: { title: string; children: ReactNode }) => ReactNode;
}) {
  const entries = useEntries().data;
  const graph = useMemo(() => new FamilyGraph(entries ?? []), [entries]);
  const { openEntry, openFamily } = useUi();
  const name = (id: string) => graph.byId.get(id)?.name ?? 'Unknown';
  const rows: [string, { id: string; note?: string }[]][] = [
    [
      'Parents',
      graph
        .parentsOf(entry.id)
        .map((p) => ({ id: p.entryId, note: p.kind !== 'Birth' ? p.kind : undefined })),
    ],
    ['Partners', graph.partnersOf(entry.id).map((p) => ({ id: p.entryId, note: p.kind }))],
    [
      'Children',
      graph
        .childrenOf(entry.id)
        .map((c) => ({ id: c.entryId, note: c.kind !== 'Birth' ? c.kind : undefined })),
    ],
    [
      'Siblings',
      graph.siblingsOf(entry.id).map((s) => ({ id: s.entryId, note: s.half ? 'half' : undefined })),
    ],
  ];
  if (rows.every(([, list]) => !list.length)) return null;
  return (
    <Section title="Family">
      <dl className="grid grid-cols-[6rem_1fr] gap-x-3 gap-y-1">
        {rows
          .filter(([, list]) => list.length)
          .map(([label, list]) => (
            <div key={label} className="contents">
              <dt className="text-muted">{label}</dt>
              <dd>
                {list.map((r, i) => (
                  <span key={r.id}>
                    {i > 0 && ', '}
                    <button
                      type="button"
                      onClick={() => openEntry(r.id)}
                      className="font-medium hover:text-accent"
                    >
                      {name(r.id)}
                    </button>
                    {r.note && (
                      <span className="text-sm text-muted"> ({r.note.toLowerCase()})</span>
                    )}
                  </span>
                ))}
              </dd>
            </div>
          ))}
      </dl>
      <button
        type="button"
        onClick={() => openFamily(entry.id)}
        className="mt-2 text-sm text-accent hover:underline"
      >
        Show the family tree
      </button>
    </Section>
  );
}
