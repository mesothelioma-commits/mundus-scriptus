import type { ReactNode } from 'react';
import { membershipsOf, type Entry } from '@wb/core/shared';
import { useEntries } from '@/lib/queries';
import { useUi } from '@/app/store';

/** On an entry page: the factions this person (or thing) belongs to. */
export function EntryFactions({
  entry,
  Section,
}: {
  entry: Entry;
  Section: (p: { title: string; children: ReactNode }) => ReactNode;
}) {
  const all = useEntries().data ?? [];
  const openFaction = useUi((s) => s.openFaction);
  const memberships = membershipsOf(entry.id, all);
  if (!memberships.length) return null;
  return (
    <Section title="Factions">
      <ul className="space-y-1">
        {memberships.map(({ faction, member }) => (
          <li key={faction.id}>
            <button
              type="button"
              onClick={() => openFaction(faction.id)}
              className="font-medium hover:text-accent"
            >
              {faction.name}
            </button>
            {member && (member.role || member.status !== 'Active') && (
              <span className="text-sm text-muted">
                {' '}
                ·{' '}
                {[member.role, member.status !== 'Active' ? member.status : null]
                  .filter(Boolean)
                  .join(', ')}
              </span>
            )}
          </li>
        ))}
      </ul>
    </Section>
  );
}
