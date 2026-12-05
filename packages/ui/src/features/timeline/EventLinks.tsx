import {
  TIMELINE_EVENT,
  eventData,
  eventSpan,
  formatRange,
  type Calendar,
  type Entry,
} from '@wb/core/shared';
import { useTimeline } from '@/lib/queries';
import { useUi } from '@/app/store';

function useCalendar(): { calendar: Calendar | undefined; events: Entry[] } {
  const data = useTimeline();
  const calendarId = useUi((s) => s.calendarId);
  const calendars = data.data?.calendars ?? [];
  return {
    calendar: calendars.find((c) => c.id === calendarId) ?? calendars[0],
    events: data.data?.events ?? [],
  };
}

const byTime = (c: Calendar) => (a: Entry, b: Entry) => {
  const da = eventData(a);
  const db = eventData(b);
  if (da.start === null || db.start === null) return da.start === null ? 1 : -1;
  return (
    eventSpan(c.def, da.start, da.end, da.precision)[0] -
    eventSpan(c.def, db.start, db.end, db.precision)[0]
  );
};

/** Events a scene tells, shown in its header. */
export function SceneEvents({ sceneId }: { sceneId: string }) {
  const { calendar, events } = useCalendar();
  const open = useUi((s) => s.openTimelineEvent);
  if (!calendar) return null;
  const linked = events.filter((e) => eventData(e).scenes.includes(sceneId)).sort(byTime(calendar));
  if (!linked.length) return null;
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted">
      <span>Tells</span>
      {linked.map((e) => {
        const d = eventData(e);
        return (
          <button
            key={e.id}
            type="button"
            onClick={() => open(e.id)}
            className="rounded-control border px-2 py-0.5 hover:border-accent hover:text-accent"
          >
            {e.name}
            {d.start !== null && (
              <span className="text-muted">
                , {formatRange(calendar.def, d.start, d.end, d.precision)}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** On an entry page: when an event happened, or the events an entry takes part in. */
export function EntryTimeline({
  entry,
  Section,
}: {
  entry: Entry;
  Section: (p: { title: string; children: React.ReactNode }) => React.ReactNode;
}) {
  const { calendar, events } = useCalendar();
  const open = useUi((s) => s.openTimelineEvent);
  if (!calendar) return null;

  if (entry.type === TIMELINE_EVENT) {
    const d = eventData(entry);
    return (
      <Section title="On the timeline">
        <p>
          {d.start === null ? (
            <span className="text-muted">No date yet.</span>
          ) : (
            formatRange(calendar.def, d.start, d.end, d.precision)
          )}{' '}
          <button
            type="button"
            onClick={() => open(entry.id)}
            className="ml-2 text-sm text-accent hover:underline"
          >
            Show on timeline
          </button>
        </p>
      </Section>
    );
  }

  const involved = events.filter((e) => {
    const d = eventData(e);
    return d.participants.includes(entry.id) || d.places.includes(entry.id);
  });
  if (!involved.length) return null;
  return (
    <Section title="Timeline">
      <ol className="space-y-1">
        {involved.sort(byTime(calendar)).map((e) => {
          const d = eventData(e);
          return (
            <li key={e.id} className="flex gap-3">
              <span className="w-[10rem] shrink-0 text-sm text-muted">
                {d.start === null
                  ? 'Undated'
                  : formatRange(calendar.def, d.start, d.end, d.precision)}
              </span>
              <button
                type="button"
                onClick={() => open(e.id)}
                className="text-left hover:text-accent"
              >
                {e.name}
                {d.kind !== 'Event' && (
                  <span className="text-muted"> ({d.kind.toLowerCase()})</span>
                )}
              </button>
            </li>
          );
        })}
      </ol>
    </Section>
  );
}
