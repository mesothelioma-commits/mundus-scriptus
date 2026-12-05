import type { ReactNode } from 'react';
import { TECHNOLOGY, techData, type Entry } from '@wb/core/shared';
import { useEntries } from '@/lib/queries';
import { useUi } from '@/app/store';

/** On an entry page: what a technology needs and enables, or the technologies someone has. */
export function EntryTechnology({
  entry,
  Section,
}: {
  entry: Entry;
  Section: (p: { title: string; children: ReactNode }) => ReactNode;
}) {
  const entries = useEntries();
  const openTechnology = useUi((s) => s.openTechnology);
  const techs = (entries.data ?? []).filter((e) => e.type === TECHNOLOGY);

  const link = (t: Entry) => (
    <button
      key={t.id}
      type="button"
      onClick={() => openTechnology(t.id)}
      className="font-medium hover:text-accent"
    >
      {t.name}
    </button>
  );
  const list = (items: Entry[]) =>
    items.map((t, i) => (
      <span key={t.id}>
        {i > 0 && ', '}
        {link(t)}
      </span>
    ));

  if (entry.type === TECHNOLOGY) {
    const ids = techData(entry).prerequisites;
    const needs = techs.filter((t) => ids.includes(t.id));
    const enables = techs.filter((t) => techData(t).prerequisites.includes(entry.id));
    if (!needs.length && !enables.length) return null;
    return (
      <Section title="In the tech tree">
        {needs.length > 0 && <p>Needs {list(needs)}</p>}
        {enables.length > 0 && <p>Makes possible {list(enables)}</p>}
      </Section>
    );
  }

  const held = techs.filter((t) => techData(t).heldBy.includes(entry.id));
  if (!held.length) return null;
  return (
    <Section title="Technology">
      <p>{list(held)}</p>
    </Section>
  );
}
