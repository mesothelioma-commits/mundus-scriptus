import { useMemo, useState } from 'react';
import { AlertTriangle, ArrowLeft, Info, Pencil, Plus, X } from 'lucide-react';
import {
  TIMELINE_EVENT,
  continuityIssues,
  eventData,
  eventSpan,
  formatRange,
  fromDay,
  toDay,
  type Calendar,
  type Entry,
} from '@wb/core/shared';
import { codexApi, useBinder, useCodexMutation, useEntries, useTimeline } from '@/lib/queries';
import { useUi } from '@/app/store';
import { cn } from '@/lib/cn';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Select } from '@/components/ui/Field';
import { Segmented } from '@/components/ui/Segmented';
import { EntryPicker } from '@/components/EntryPicker';
import { toastError } from '@/components/ui/Toast';
import { CalendarDialog } from './CalendarDialog';
import { EventPanel } from './EventPanel';
import { TimelineChart } from './TimelineChart';

type View = 'timeline' | 'list' | 'continuity';

export function TimelineTool() {
  const { openTool, calendarId, setCalendar, timelineEventId, openTimelineEvent } = useUi();
  const data = useTimeline();
  const entries = useEntries();
  const binder = useBinder();
  const create = useCodexMutation(codexApi.createEntry);
  const [view, setView] = useState<View>('timeline');
  const [hiddenLanes, setHiddenLanes] = useState<string[]>([]);
  const [person, setPerson] = useState<string | null>(null);
  const [editingCal, setEditingCal] = useState<Calendar | 'new' | null>(null);

  const calendars = data.data?.calendars ?? [];
  const calendar = calendars.find((c) => c.id === calendarId) ?? calendars[0];
  const allEvents = useMemo(() => data.data?.events ?? [], [data.data]);
  const lanes = useMemo(
    () => [...new Set(['History', 'Plot', ...allEvents.map((e) => eventData(e).lane)])],
    [allEvents],
  );
  const usedLanes = useMemo(
    () => [...new Set(allEvents.map((e) => eventData(e).lane))],
    [allEvents],
  );
  const shown = allEvents.filter((e) => {
    const d = eventData(e);
    return !hiddenLanes.includes(d.lane) && (!person || d.participants.includes(person));
  });
  const nameOf = (id: string) => entries.data?.find((e) => e.id === id)?.name ?? 'Someone';
  const sceneOrder = (binder.data ?? []).flatMap((b) =>
    b.chapters.flatMap((c) => c.scenes.map((s) => s.id)),
  );
  const issues = calendar ? continuityIssues(calendar.def, allEvents, nameOf, sceneOrder) : [];
  const warnings = issues.filter((i) => i.level === 'warning').length;
  const selected = allEvents.find((e) => e.id === timelineEventId) ?? null;

  const newEvent = () => {
    if (!calendar) return;
    // Start near the latest dated event, so new events land in view.
    const latest = Math.max(...allEvents.map((e) => eventData(e).start ?? -Infinity));
    const start = Number.isFinite(latest)
      ? toDay(calendar.def, { year: fromDay(calendar.def, latest).year, month: 1, day: 1 })
      : toDay(calendar.def, { year: 1, month: 1, day: 1 });
    const lane = usedLanes.find((l) => !hiddenLanes.includes(l)) ?? 'History';
    create.mutate(
      {
        type: TIMELINE_EVENT,
        name: 'New event',
        fields: {
          start,
          precision: 'year',
          kind: 'Event',
          lane,
          participants: person ? [person] : [],
        },
      },
      { onSuccess: (e) => openTimelineEvent(e.id), onError: toastError },
    );
  };

  if (data.isPending) return <div aria-busy="true" className="h-full" />;
  if (data.isError || !calendar)
    return <div className="p-8 text-danger">{data.error?.message ?? 'No calendar'}</div>;

  return (
    <div className="flex h-full min-h-0">
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="border-b bg-surface px-6 pt-3 pb-2 max-sm:px-3">
          <Button variant="quiet" size="sm" onClick={() => openTool(null)}>
            <ArrowLeft className="size-4" /> Tools
          </Button>
          <div className="mt-1 flex flex-wrap items-center gap-3">
            <h1 className="mr-2 text-2xl sm:text-display">Timeline</h1>
            <Segmented<View>
              label="View"
              value={view}
              onChange={setView}
              options={[
                { value: 'timeline', label: 'Timeline' },
                { value: 'list', label: 'List' },
                {
                  value: 'continuity',
                  label: warnings ? `Continuity (${warnings})` : 'Continuity',
                },
              ]}
            />
            <div className="ml-auto flex flex-wrap items-center gap-2 max-sm:ml-0">
              <Select
                aria-label="Calendar"
                value={calendar.id}
                onChange={(e) => setCalendar(e.target.value)}
                className="h-8 w-auto"
              >
                {calendars.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
              <Button
                variant="quiet"
                size="icon-sm"
                aria-label={`Edit ${calendar.name}`}
                onClick={() => setEditingCal(calendar)}
              >
                <Pencil className="size-3.5" />
              </Button>
              <Button variant="quiet" size="sm" onClick={() => setEditingCal('new')}>
                New calendar
              </Button>
              <Button onClick={newEvent}>
                <Plus className="size-4" /> New event
              </Button>
            </div>
          </div>
          {view !== 'continuity' && usedLanes.length > 0 && (
            <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
              <span className="text-muted">Lanes</span>
              {usedLanes.map((l) => {
                const on = !hiddenLanes.includes(l);
                return (
                  <button
                    key={l}
                    type="button"
                    aria-pressed={on}
                    onClick={() =>
                      setHiddenLanes((h) => (on ? [...h, l] : h.filter((x) => x !== l)))
                    }
                    className={cn(
                      'h-7 rounded-control border px-2.5',
                      on ? 'border-accent bg-accent-soft text-ink' : 'text-muted line-through',
                    )}
                  >
                    {l}
                  </button>
                );
              })}
              <span className="ml-3 text-muted">Only events with</span>
              {person ? (
                <span className="inline-flex h-7 items-center gap-1 rounded-control border border-accent bg-accent-soft pr-1 pl-2.5">
                  {nameOf(person)}
                  <button
                    type="button"
                    aria-label="Show everyone"
                    onClick={() => setPerson(null)}
                    className="text-muted hover:text-ink"
                  >
                    <X className="size-3.5" />
                  </button>
                </span>
              ) : (
                <EntryPicker
                  onPick={(e) => setPerson(e.id)}
                  trigger={
                    <Button variant="quiet" size="sm">
                      anyone
                    </Button>
                  }
                />
              )}
            </div>
          )}
        </header>

        {allEvents.length === 0 ? (
          <EmptyState
            title="No events yet"
            action={<Button onClick={newEvent}>Add the first event</Button>}
          >
            Births and deaths, wars, foundings, the night the bells rang thirteen. Events can be
            linked to characters, places and the scenes that tell them.
          </EmptyState>
        ) : view === 'timeline' ? (
          shown.some((e) => eventData(e).start !== null) ? (
            <TimelineChart
              calendar={calendar.def}
              events={shown}
              laneOrder={['History', 'Plot']}
              selected={timelineEventId}
              onSelect={openTimelineEvent}
            />
          ) : (
            <EmptyState title="Nothing to draw">
              No dated events match these filters. Give an event a date, or show more lanes.
            </EmptyState>
          )
        ) : view === 'list' ? (
          <EventList
            calendar={calendar}
            events={shown}
            selected={timelineEventId}
            onSelect={openTimelineEvent}
            nameOf={nameOf}
          />
        ) : (
          <ContinuityList issues={issues} events={allEvents} onSelect={openTimelineEvent} />
        )}
      </div>

      {selected && (
        <EventPanel
          key={selected.id}
          event={selected}
          calendar={calendar.def}
          lanes={lanes}
          onClose={() => openTimelineEvent(null)}
        />
      )}

      <CalendarDialog
        open={editingCal !== null}
        onOpenChange={(o) => !o && setEditingCal(null)}
        calendar={editingCal === 'new' ? null : editingCal}
        calendars={calendars}
        onSaved={(c) => setCalendar(c.id)}
      />
    </div>
  );
}

function EventList({
  calendar,
  events,
  selected,
  onSelect,
  nameOf,
}: {
  calendar: Calendar;
  events: Entry[];
  selected: string | null;
  onSelect: (id: string) => void;
  nameOf: (id: string) => string;
}) {
  const sorted = [...events].sort((a, b) => {
    const da = eventData(a);
    const db = eventData(b);
    if (da.start === null) return 1;
    if (db.start === null) return -1;
    return (
      eventSpan(calendar.def, da.start, da.end, da.precision)[0] -
      eventSpan(calendar.def, db.start, db.end, db.precision)[0]
    );
  });
  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-6 max-sm:px-3 py-4">
      <table className="w-full text-left text-sm">
        <thead className="border-b text-muted">
          <tr>
            {['When', 'Event', 'Kind', 'Lane', 'Who was there'].map((h) => (
              <th key={h} scope="col" className="px-3 py-2 font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y">
          {sorted.map((e) => {
            const d = eventData(e);
            return (
              <tr
                key={e.id}
                onClick={() => onSelect(e.id)}
                className={cn(
                  'cursor-pointer hover:bg-surface',
                  e.id === selected && 'bg-accent-soft',
                )}
              >
                <td className="px-3 py-2 whitespace-nowrap">
                  {d.start === null ? (
                    <span className="text-muted">Undated</span>
                  ) : (
                    formatRange(calendar.def, d.start, d.end, d.precision)
                  )}
                </td>
                <td className="px-3 py-2">
                  <button
                    type="button"
                    className="text-left font-medium hover:text-accent"
                    onClick={() => onSelect(e.id)}
                  >
                    {e.name}
                  </button>
                  {e.summary && <div className="line-clamp-1 text-xs text-muted">{e.summary}</div>}
                </td>
                <td className="px-3 py-2">{d.kind}</td>
                <td className="px-3 py-2">{d.lane}</td>
                <td className="px-3 py-2">{d.participants.map(nameOf).join(', ')}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function ContinuityList({
  issues,
  events,
  onSelect,
}: {
  issues: ReturnType<typeof continuityIssues>;
  events: Entry[];
  onSelect: (id: string) => void;
}) {
  const name = (id: string) => events.find((e) => e.id === id)?.name ?? '';
  return (
    <div className="mx-auto w-full max-w-[48rem] min-h-0 flex-1 overflow-y-auto px-6 max-sm:px-3 py-5">
      <p className="mb-4 text-muted">
        Problems readers tend to notice. Births, deaths, places and exact dates make these checks
        possible.
      </p>
      {issues.length === 0 ? (
        <p className="rounded-card border border-success p-4">No continuity problems found.</p>
      ) : (
        <ul className="space-y-2">
          {issues.map((i) => (
            <li key={i.id} className="flex items-start gap-3 rounded-card border bg-surface p-3">
              {i.level === 'warning' ? (
                <AlertTriangle
                  className="mt-0.5 size-4 shrink-0 text-warning"
                  aria-label="Warning"
                />
              ) : (
                <Info className="mt-0.5 size-4 shrink-0 text-muted" aria-label="Note" />
              )}
              <div className="min-w-0 flex-1">
                <div>{i.message}</div>
                <div className="mt-1 flex flex-wrap gap-2">
                  {i.eventIds.map((id) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onSelect(id)}
                      className="text-sm text-accent hover:underline"
                    >
                      {name(id)}
                    </button>
                  ))}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
