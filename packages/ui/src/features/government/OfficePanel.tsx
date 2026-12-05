import { Plus, Trash2 } from 'lucide-react';
import {
  HOW_TAKEN,
  deathDays,
  formatDate,
  sortedTerms,
  type Calendar,
  type Entry,
  type Term,
} from '@wb/core/shared';
import { useEntries } from '@/lib/queries';
import { useUi } from '@/app/store';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Field';
import { EntryPicker } from '@/components/EntryPicker';
import { useEntryDraft } from '@/features/codex/useEntryDraft';
import { DateInput } from '@/features/timeline/DateInput';

/** Who has held an office, when, and how they came to it. */
export function OfficeHolders({
  office,
  calendar,
  events,
}: {
  office: Entry;
  calendar: Calendar;
  events: Entry[];
}) {
  const { draft, setField } = useEntryDraft(office);
  const entries = useEntries();
  const openEntry = useUi((s) => s.openEntry);
  const terms = sortedTerms(draft);
  const deaths = deathDays(events);
  const nameOf = (id: string) => entries.data?.find((e) => e.id === id)?.name ?? 'Unknown';

  const save = (next: Term[]) => setField('holders', next);
  const change = (id: string, patch: Partial<Term>) =>
    save(terms.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  const add = (holderId: string) => {
    // A new holder usually takes over from the current one: end the current term where the new one starts.
    const last = terms.at(-1);
    const from = last?.to ?? null;
    save([
      ...terms,
      {
        id: crypto.randomUUID(),
        holderId,
        from,
        to: null,
        how: String(draft.fields.chosenBy ?? 'Appointed'),
      },
    ]);
  };

  return (
    <section className="border-b px-4 pb-5" aria-label="Holders">
      <h3 className="mb-1 text-md font-medium">Holders</h3>
      <p className="mb-3 text-xs text-muted">
        Oldest first. Leave the end empty for whoever holds it now.
      </p>
      {terms.length === 0 && (
        <p className="mb-2 text-sm text-warning">Vacant: nobody has held this office yet.</p>
      )}
      <ol className="space-y-2">
        {terms.map((t) => {
          const died = deaths.get(t.holderId);
          return (
            <li key={t.id} className="rounded-card border bg-surface p-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => openEntry(t.holderId)}
                  className="min-w-0 flex-1 truncate text-left font-medium hover:text-accent"
                >
                  {nameOf(t.holderId)}
                </button>
                {t.to === null && (
                  <span className="rounded-control bg-accent-soft px-1.5 text-xs text-accent">
                    Current
                  </span>
                )}
                <Button
                  variant="quiet"
                  size="icon-sm"
                  aria-label={`Remove ${nameOf(t.holderId)}'s term`}
                  onClick={() => save(terms.filter((x) => x.id !== t.id))}
                >
                  <Trash2 className="size-3.5" />
                </Button>
              </div>
              <div className="mt-2 space-y-1.5 text-sm">
                <div className="flex items-center gap-2">
                  <span className="w-10 text-muted">From</span>
                  <DateInput
                    label={`${nameOf(t.holderId)} from`}
                    calendar={calendar.def}
                    value={t.from}
                    precision="year"
                    onChange={(v) => change(t.id, { from: v })}
                  />
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-10 text-muted">Until</span>
                  {t.to === null ? (
                    <Button
                      variant="quiet"
                      size="sm"
                      onClick={() => change(t.id, { to: t.from ?? 0 })}
                    >
                      Still serving. Set an end
                    </Button>
                  ) : (
                    <>
                      <DateInput
                        label={`${nameOf(t.holderId)} until`}
                        calendar={calendar.def}
                        value={t.to}
                        precision="year"
                        onChange={(v) => change(t.id, { to: v })}
                      />
                      <Button variant="quiet" size="sm" onClick={() => change(t.id, { to: null })}>
                        Clear
                      </Button>
                    </>
                  )}
                </div>
                <label className="flex items-center gap-2">
                  <span className="w-10 text-muted">How</span>
                  <Select
                    value={t.how}
                    onChange={(e) => change(t.id, { how: e.target.value })}
                    className="h-8 w-auto"
                  >
                    {[...new Set([...HOW_TAKEN, t.how])].map((h) => (
                      <option key={h}>{h}</option>
                    ))}
                  </Select>
                </label>
                {died !== undefined && (
                  <p className="text-xs text-muted">
                    Died {formatDate(calendar.def, died, 'year')} (from the timeline).
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ol>
      <EntryPicker
        type="character"
        onPick={(e) => add(e.id)}
        trigger={
          <Button variant="secondary" size="sm" className="mt-3">
            <Plus className="size-3.5" /> Add a holder
          </Button>
        }
      />
    </section>
  );
}
