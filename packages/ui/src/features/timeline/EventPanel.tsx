import { useState } from 'react';
import { Check, ExternalLink, Plus, Trash2, X } from 'lucide-react';
import {
  EVENT_KINDS,
  SIGNIFICANCE,
  eventData,
  type CalendarDef,
  type Entry,
  type Precision,
} from '@wb/core/shared';
import { codexApi, useBinder, useCodexMutation, useEntries } from '@/lib/queries';
import { useUi } from '@/app/store';
import { cn } from '@/lib/cn';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/Dialog';
import { FieldRow, Input, Select, Textarea } from '@/components/ui/Field';
import { Popover } from '@/components/ui/Menu';
import { EntryPicker } from '@/components/EntryPicker';
import { toastError } from '@/components/ui/Toast';
import { useEntryDraft } from '@/features/codex/useEntryDraft';
import { DateInput } from './DateInput';
import { useManuscriptLabels } from '@/features/manuscript/labels';
import { SidePane } from '@/components/ui/SidePane';

/** Edit one event: when it happened, who and where, and which scenes tell it. */
export function EventPanel({
  event,
  calendar,
  lanes,
  onClose,
}: {
  event: Entry;
  calendar: CalendarDef;
  lanes: string[];
  onClose: () => void;
}) {
  const { draft, update, setField, saving } = useEntryDraft(event);
  const d = eventData(draft);
  const entries = useEntries();
  const { openEntry, openScene } = useUi();
  const remove = useCodexMutation(codexApi.deleteEntry);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [lane, setLane] = useState(d.lane);
  const nameOf = (id: string) => entries.data?.find((e) => e.id === id)?.name ?? 'Unknown';

  const list = (key: 'participants' | 'places', title: string, help: string) => (
    <FieldRow label={title} help={help}>
      {(id) => (
        <div id={id} className="flex flex-wrap items-center gap-1.5">
          {d[key].map((eid) => (
            <span
              key={eid}
              className="inline-flex h-7 items-center gap-1 rounded-control border bg-surface pr-1 pl-2 text-sm"
            >
              <button type="button" className="hover:text-accent" onClick={() => openEntry(eid)}>
                {nameOf(eid)}
              </button>
              <button
                type="button"
                aria-label={`Remove ${nameOf(eid)}`}
                className="text-muted hover:text-ink"
                onClick={() =>
                  setField(
                    key,
                    d[key].filter((x) => x !== eid),
                  )
                }
              >
                <X className="size-3.5" />
              </button>
            </span>
          ))}
          <EntryPicker
            multiple
            exclude={[draft.id]}
            selected={d[key]}
            onPick={(e) =>
              setField(
                key,
                d[key].includes(e.id) ? d[key].filter((x) => x !== e.id) : [...d[key], e.id],
              )
            }
            trigger={
              <Button variant="quiet" size="sm" aria-label={`Add to ${title}`}>
                <Plus className="size-3.5" /> Add
              </Button>
            }
          />
        </div>
      )}
    </FieldRow>
  );

  return (
    <SidePane
      open
      onOpenChange={(o) => !o && onClose()}
      ownHeader
      title="Event"
      ariaLabel="Event"
      className="flex w-[26rem] shrink-0 flex-col border-l bg-panel"
    >
      <div className="flex items-center gap-2 border-b px-4 py-2">
        <input
          aria-label="Event name"
          value={draft.name}
          onChange={(e) => update({ name: e.target.value })}
          className="min-w-0 flex-1 bg-transparent font-heading text-lg outline-none"
        />
        <span className="text-xs text-muted" aria-live="polite">
          {saving ? 'Saving…' : ''}
        </span>
        <Button variant="quiet" size="icon-sm" aria-label="Close" onClick={onClose}>
          <X className="size-4" />
        </Button>
      </div>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
        <div className="grid grid-cols-2 gap-3">
          <FieldRow label="Kind">
            {(id) => (
              <Select id={id} value={d.kind} onChange={(e) => setField('kind', e.target.value)}>
                {EVENT_KINDS.map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </Select>
            )}
          </FieldRow>
          <FieldRow label="Lane" help="Rows on the timeline.">
            {(id) => (
              <>
                <Input
                  id={id}
                  list="event-lanes"
                  value={lane}
                  onChange={(e) => setLane(e.target.value)}
                  onBlur={() => lane.trim() && lane !== d.lane && setField('lane', lane.trim())}
                />
                <datalist id="event-lanes">
                  {lanes.map((l) => (
                    <option key={l} value={l} />
                  ))}
                </datalist>
              </>
            )}
          </FieldRow>
        </div>

        <fieldset>
          <legend className="mb-1.5 text-sm font-medium">When</legend>
          <div
            className="mb-2 inline-flex rounded-control border bg-panel p-0.5"
            role="radiogroup"
            aria-label="How exact"
          >
            {(['day', 'month', 'year'] as Precision[]).map((p) => (
              <button
                key={p}
                type="button"
                role="radio"
                aria-checked={d.precision === p}
                onClick={() => setField('precision', p)}
                className={cn(
                  'h-7 rounded-control px-2.5 text-sm',
                  d.precision === p
                    ? 'bg-surface font-medium shadow-[0_0_0_1px_var(--wb-line)]'
                    : 'text-muted hover:text-ink',
                )}
              >
                {p === 'day' ? 'Exact day' : p === 'month' ? 'Month' : 'Year only'}
              </button>
            ))}
          </div>
          <div className="space-y-2">
            <DateInput
              label="Starts"
              calendar={calendar}
              value={d.start}
              precision={d.precision}
              onChange={(v) => setField('start', v)}
            />
            {d.end === null ? (
              <Button
                variant="quiet"
                size="sm"
                disabled={d.start === null}
                onClick={() => setField('end', d.start)}
              >
                <Plus className="size-3.5" /> Add an end date
              </Button>
            ) : (
              <div className="flex items-center gap-2">
                <span className="text-sm text-muted">to</span>
                <DateInput
                  label="Ends"
                  calendar={calendar}
                  value={d.end}
                  precision={d.precision}
                  onChange={(v) => setField('end', v)}
                />
                <Button
                  variant="quiet"
                  size="icon-sm"
                  aria-label="Remove end date"
                  onClick={() => setField('end', null)}
                >
                  <X className="size-3.5" />
                </Button>
              </div>
            )}
          </div>
          {d.start === null && (
            <p className="mt-1.5 text-xs text-warning">
              Undated events are listed but not drawn on the timeline.
            </p>
          )}
        </fieldset>

        <FieldRow label="What happened">
          {(id) => (
            <Textarea
              id={id}
              value={draft.summary}
              onChange={(e) => update({ summary: e.target.value })}
            />
          )}
        </FieldRow>

        {list(
          'participants',
          'Who was there',
          'Births and deaths set the life span the continuity check uses.',
        )}
        {list('places', 'Where', 'Two exact-day events in different places can’t share a person.')}

        <FieldRow label="Significance">
          {(id) => (
            <Select
              id={id}
              value={d.significance ?? ''}
              onChange={(e) => setField('significance', e.target.value || null)}
            >
              <option value="">Not set</option>
              {SIGNIFICANCE.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </Select>
          )}
        </FieldRow>

        <ScenePicker
          selected={d.scenes}
          onChange={(s) => setField('scenes', s)}
          onOpen={openScene}
        />
      </div>
      <div className="flex items-center gap-2 border-t p-3">
        <Button variant="secondary" size="sm" onClick={() => openEntry(draft.id)}>
          <ExternalLink className="size-3.5" /> Open in codex
        </Button>
        <Button
          variant="danger"
          size="sm"
          className="ml-auto"
          onClick={() => setConfirmDelete(true)}
        >
          <Trash2 className="size-3.5" /> Delete
        </Button>
      </div>
      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={`Delete ${draft.name}?`}
        description="The event is removed from the timeline and the codex."
        confirmLabel="Delete event"
        onConfirm={() => remove.mutate(draft.id, { onSuccess: onClose, onError: toastError })}
      />
    </SidePane>
  );
}

/** Link the scenes that tell this event. */
function ScenePicker({
  selected,
  onChange,
  onOpen,
}: {
  selected: string[];
  onChange: (ids: string[]) => void;
  onOpen: (id: string) => void;
}) {
  const binder = useBinder();
  const labels = useManuscriptLabels();
  const scenes = (binder.data ?? []).flatMap((b) =>
    b.chapters.flatMap((c) =>
      c.scenes.map((s) => ({
        ...s,
        title: labels.scene.get(s.id) ?? s.title,
        where: labels.sceneWhere.get(s.id) ?? `${c.title}, ${b.title}`,
      })),
    ),
  );
  const titled = (id: string) => scenes.find((s) => s.id === id);
  return (
    <FieldRow
      label="Told in scenes"
      help="Scenes show the events they cover, and the continuity check notices scenes told out of order."
    >
      {(id) => (
        <div id={id} className="space-y-1.5">
          {selected
            .map(titled)
            .filter((s) => !!s)
            .map((s) => (
              <div
                key={s.id}
                className="flex items-center gap-2 rounded-control border bg-surface px-2 py-1 text-sm"
              >
                <button
                  type="button"
                  className="min-w-0 flex-1 truncate text-left hover:text-accent"
                  onClick={() => onOpen(s.id)}
                >
                  {s.title} <span className="text-muted">in {s.where}</span>
                </button>
                <button
                  type="button"
                  aria-label={`Unlink ${s.title}`}
                  className="text-muted hover:text-ink"
                  onClick={() => onChange(selected.filter((x) => x !== s.id))}
                >
                  <X className="size-3.5" />
                </button>
              </div>
            ))}
          <Popover
            className="max-h-[20rem] w-[20rem] overflow-y-auto p-1"
            trigger={
              <Button variant="quiet" size="sm">
                <Plus className="size-3.5" /> Link a scene
              </Button>
            }
          >
            <ul>
              {scenes.map((s) => {
                const on = selected.includes(s.id);
                return (
                  <li key={s.id}>
                    <button
                      type="button"
                      aria-pressed={on}
                      onClick={() =>
                        onChange(on ? selected.filter((x) => x !== s.id) : [...selected, s.id])
                      }
                      className="flex w-full items-center gap-2 rounded-control px-2 py-1.5 text-left hover:bg-accent-soft"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate">{s.title}</span>
                        <span className="block truncate text-xs text-muted">{s.where}</span>
                      </span>
                      {on && <Check className="size-4 text-accent" />}
                    </button>
                  </li>
                );
              })}
            </ul>
          </Popover>
        </div>
      )}
    </FieldRow>
  );
}
