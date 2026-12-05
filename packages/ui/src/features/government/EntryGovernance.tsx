import type { ReactNode } from 'react';
import { GOVERNMENT, OFFICE, formatDate, sortedTerms, type Entry } from '@wb/core/shared';
import { useEntries, useTimeline } from '@/lib/queries';
import { useUi } from '@/app/store';

/** On an entry page: the governments ruling a place, or the offices a person has held. */
export function EntryGovernance({
  entry,
  Section,
}: {
  entry: Entry;
  Section: (p: { title: string; children: ReactNode }) => ReactNode;
}) {
  const entries = useEntries();
  const timeline = useTimeline();
  const { openGovernment, calendarId } = useUi();
  const all = entries.data ?? [];
  const calendar =
    timeline.data?.calendars.find((c) => c.id === calendarId) ?? timeline.data?.calendars[0];
  const governmentOf = (office: Entry): Entry | undefined => {
    let cur: Entry | undefined = office;
    const seen = new Set<string>();
    while (cur && cur.type !== GOVERNMENT && !seen.has(cur.id)) {
      seen.add(cur.id);
      cur = all.find((e) => e.id === cur!.parentId);
    }
    return cur?.type === GOVERNMENT ? cur : undefined;
  };

  const ruling = all.filter(
    (g) =>
      g.type === GOVERNMENT &&
      ((Array.isArray(g.fields.rulesOver) && g.fields.rulesOver.includes(entry.id)) ||
        g.fields.capital === entry.id),
  );
  const held = all
    .filter((o) => o.type === OFFICE)
    .flatMap((o) =>
      sortedTerms(o)
        .filter((t) => t.holderId === entry.id)
        .map((t) => ({ office: o, term: t })),
    );

  if (!ruling.length && !held.length) return null;
  const year = (d: number | null) =>
    d === null || !calendar ? '?' : formatDate(calendar.def, d, 'year');

  return (
    <Section title="Government">
      <ul className="space-y-1">
        {ruling.map((g) => (
          <li key={g.id}>
            {g.fields.capital === entry.id ? 'Seat of power of ' : 'Ruled by '}
            <button
              type="button"
              onClick={() => openGovernment(g.id)}
              className="font-medium hover:text-accent"
            >
              {g.name}
            </button>
          </li>
        ))}
        {held.map(({ office, term }) => {
          const gov = governmentOf(office);
          return (
            <li key={term.id}>
              <button
                type="button"
                onClick={() => gov && openGovernment(gov.id)}
                className="font-medium hover:text-accent"
              >
                {office.name}
              </button>
              {gov && <span className="text-muted"> of {gov.name}</span>}
              <span className="text-sm text-muted">
                {', '}
                {term.from === null && term.to === null
                  ? 'dates unknown'
                  : `${year(term.from)} to ${term.to === null ? 'now' : year(term.to)}`}
              </span>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}
