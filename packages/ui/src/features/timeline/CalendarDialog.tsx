import { useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import {
  DEFAULT_CALENDAR,
  fromDay,
  yearLength,
  type Calendar,
  type CalendarDef,
} from '@wb/core/shared';
import { calendarApi, useCalendarMutation } from '@/lib/queries';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog, Dialog } from '@/components/ui/Dialog';
import { FieldRow, Input, Select } from '@/components/ui/Field';
import { toastError } from '@/components/ui/Toast';

/**
 * Create or edit a calendar: its months, era names, and how its years line up with another
 * calendar ("year 1 here is year 340 in the Common reckoning").
 */
export function CalendarDialog({
  open,
  onOpenChange,
  calendar,
  calendars,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  /** null to create a new calendar. */
  calendar: Calendar | null;
  calendars: Calendar[];
  onSaved: (c: Calendar) => void;
}) {
  const [name, setName] = useState('');
  const [def, setDef] = useState<CalendarDef>(DEFAULT_CALENDAR);
  const [refId, setRefId] = useState('');
  const [refYear, setRefYear] = useState('1');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [wasOpen, setWasOpen] = useState(false);
  const others = calendars.filter((c) => c.id !== calendar?.id);
  const ref = others.find((c) => c.id === refId) ?? others[0];

  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setName(calendar?.name ?? 'New calendar');
      const d = calendar?.def ?? {
        ...DEFAULT_CALENDAR,
        months: DEFAULT_CALENDAR.months.map((m) => ({ ...m })),
      };
      setDef(d);
      const r = others[0];
      setRefId(r?.id ?? '');
      setRefYear(r ? String(fromDay(r.def, d.epoch).year) : '1');
    }
  }

  const create = useCalendarMutation(calendarApi.create);
  const update = useCalendarMutation(calendarApi.update);
  const remove = useCalendarMutation(calendarApi.remove);

  const setMonth = (i: number, patch: Partial<{ name: string; days: number }>) =>
    setDef((d) => ({ ...d, months: d.months.map((m, j) => (j === i ? { ...m, ...patch } : m)) }));
  const moveMonth = (i: number, delta: number) =>
    setDef((d) => {
      const months = [...d.months];
      const j = i + delta;
      if (j < 0 || j >= months.length) return d;
      [months[i], months[j]] = [months[j]!, months[i]!];
      return { ...d, months };
    });

  /** Line up year 1 of this calendar with a year in the reference calendar. */
  const epochFor = (year: string) => {
    if (!ref) return def.epoch;
    const y = Number(year);
    if (!Number.isInteger(y)) return def.epoch;
    return ref.def.epoch + (y - 1) * yearLength(ref.def);
  };

  const save = () => {
    const next = { ...def, epoch: epochFor(refYear) };
    const opts = {
      onSuccess: (c: Calendar) => (onSaved(c), onOpenChange(false)),
      onError: toastError,
    };
    if (calendar) update.mutate({ id: calendar.id, name: name.trim(), def: next }, opts);
    else create.mutate({ name: name.trim(), def: next }, opts);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={calendar ? `Edit ${calendar.name}` : 'New calendar'}
      description="Dates are stored independently of calendars, so editing a calendar changes how dates are shown, not when events happen."
      width="w-[40rem]"
      footer={
        <>
          {calendar && others.length > 0 && (
            <Button variant="danger" className="mr-auto" onClick={() => setConfirmDelete(true)}>
              Delete calendar
            </Button>
          )}
          <Button variant="quiet" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={!name.trim() || def.months.some((m) => !m.name.trim() || m.days < 1)}
            onClick={save}
          >
            Save calendar
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-3 gap-3">
        <FieldRow label="Name" className="col-span-3">
          {(id) => <Input id={id} value={name} onChange={(e) => setName(e.target.value)} />}
        </FieldRow>
        <FieldRow label="Era name">
          {(id) => (
            <Input
              id={id}
              value={def.eraName}
              placeholder="Age of Tides"
              onChange={(e) => setDef({ ...def, eraName: e.target.value })}
            />
          )}
        </FieldRow>
        <FieldRow label="Short form" help="After the year: 34 AT">
          {(id) => (
            <Input
              id={id}
              value={def.eraAbbr}
              placeholder="AT"
              onChange={(e) => setDef({ ...def, eraAbbr: e.target.value })}
            />
          )}
        </FieldRow>
        <FieldRow label="Before the era" help="12 BT">
          {(id) => (
            <Input
              id={id}
              value={def.beforeAbbr}
              placeholder="BT"
              onChange={(e) => setDef({ ...def, beforeAbbr: e.target.value })}
            />
          )}
        </FieldRow>
      </div>

      {ref && (
        <div className="mt-4 flex flex-wrap items-center gap-2 rounded-card bg-accent-soft px-3 py-2 text-sm">
          <span>Year 1 of this calendar is year</span>
          <Input
            aria-label="Matching year"
            value={refYear}
            onChange={(e) => setRefYear(e.target.value)}
            className="h-8 w-[6rem]"
            inputMode="numeric"
          />
          <span>in</span>
          <Select
            aria-label="Reference calendar"
            value={ref.id}
            onChange={(e) => setRefId(e.target.value)}
            className="h-8 w-auto"
          >
            {others.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </div>
      )}

      <h3 className="mt-6 mb-2 border-b pb-1 text-lg">Months</h3>
      <ul className="space-y-1.5">
        {def.months.map((m, i) => (
          <li key={i} className="flex items-center gap-2">
            <span className="w-6 text-right text-xs text-muted tabular-nums">{i + 1}</span>
            <Input
              aria-label={`Month ${i + 1} name`}
              value={m.name}
              onChange={(e) => setMonth(i, { name: e.target.value })}
              className="h-8 flex-1"
            />
            <Input
              aria-label={`Month ${i + 1} days`}
              type="number"
              min={1}
              value={m.days}
              onChange={(e) => setMonth(i, { days: Math.max(1, Number(e.target.value) || 1) })}
              className="h-8 w-[5.5rem]"
            />
            <span className="text-xs text-muted">days</span>
            <Button
              variant="quiet"
              size="icon-sm"
              aria-label={`Move ${m.name} up`}
              disabled={i === 0}
              onClick={() => moveMonth(i, -1)}
            >
              <ArrowUp className="size-3.5" />
            </Button>
            <Button
              variant="quiet"
              size="icon-sm"
              aria-label={`Move ${m.name} down`}
              disabled={i === def.months.length - 1}
              onClick={() => moveMonth(i, 1)}
            >
              <ArrowDown className="size-3.5" />
            </Button>
            <Button
              variant="quiet"
              size="icon-sm"
              aria-label={`Remove ${m.name}`}
              disabled={def.months.length === 1}
              onClick={() => setDef((d) => ({ ...d, months: d.months.filter((_, j) => j !== i) }))}
            >
              <Trash2 className="size-3.5" />
            </Button>
          </li>
        ))}
      </ul>
      <div className="mt-2 flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2">
        <Button
          variant="secondary"
          size="sm"
          onClick={() =>
            setDef((d) => ({
              ...d,
              months: [...d.months, { name: `Month ${d.months.length + 1}`, days: 30 }],
            }))
          }
        >
          <Plus className="size-3.5" /> Add month
        </Button>
        <span className="text-sm text-muted tabular-nums">{yearLength(def)} days in a year</span>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={`Delete ${calendar?.name}?`}
        description="Events keep their dates; they are shown in another calendar instead."
        confirmLabel="Delete calendar"
        onConfirm={() =>
          calendar &&
          remove.mutate(calendar.id, {
            onSuccess: () => {
              setConfirmDelete(false);
              onOpenChange(false);
              onSaved(others[0]!);
            },
            onError: toastError,
          })
        }
      />
    </Dialog>
  );
}
