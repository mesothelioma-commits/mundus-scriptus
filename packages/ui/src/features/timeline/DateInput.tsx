import { useState } from 'react';
import { fromDay, toDay, type CalendarDef, type Precision } from '@wb/core/shared';
import { Input, Select } from '@/components/ui/Field';

/** The year as people write it: a positive number and whether it falls before the era. */
export function splitYear(year: number): { n: number; before: boolean } {
  return year >= 1 ? { n: year, before: false } : { n: 1 - year, before: true };
}
export const joinYear = (n: number, before: boolean) => (before ? 1 - n : n);

/**
 * A date in a world calendar: year (with era), then month and day when the precision calls
 * for them. "40 BCE" is entered as 40 with the before-era option, never as a negative number.
 */
export function DateInput({
  calendar,
  value,
  precision,
  onChange,
  label,
}: {
  calendar: CalendarDef;
  value: number | null;
  precision: Precision;
  onChange: (day: number) => void;
  label: string;
}) {
  const d = value === null ? null : fromDay(calendar, value);
  const split = d ? splitYear(d.year) : { n: 1, before: false };
  const [yearText, setYearText] = useState(d ? String(split.n) : '');
  const [shown, setShown] = useState(value);
  if (value !== shown) {
    setShown(value);
    setYearText(d ? String(split.n) : '');
  }

  const set = (patch: Partial<{ year: number; month: number; day: number }>) => {
    const base = d ?? { year: 1, month: 1, day: 1 };
    onChange(toDay(calendar, { ...base, ...patch }));
  };
  const monthDays = d ? calendar.months[d.month - 1]!.days : calendar.months[0]!.days;

  return (
    <fieldset className="flex flex-wrap items-center gap-2">
      <legend className="sr-only">{label}</legend>
      {precision === 'day' && (
        <Select
          aria-label={`${label}: day`}
          value={d?.day ?? ''}
          onChange={(e) => set({ day: Number(e.target.value) })}
          className="w-[5.25rem]"
        >
          {!d && <option value="">Day</option>}
          {Array.from({ length: monthDays }, (_, i) => (
            <option key={i} value={i + 1}>
              {i + 1}
            </option>
          ))}
        </Select>
      )}
      {precision !== 'year' && (
        <Select
          aria-label={`${label}: month`}
          value={d?.month ?? ''}
          onChange={(e) => set({ month: Number(e.target.value) })}
          className="min-w-[9rem] flex-1"
        >
          {!d && <option value="">Month</option>}
          {calendar.months.map((m, i) => (
            <option key={i} value={i + 1}>
              {m.name}
            </option>
          ))}
        </Select>
      )}
      <Input
        aria-label={`${label}: year`}
        inputMode="numeric"
        placeholder="Year"
        value={yearText}
        onChange={(e) => {
          setYearText(e.target.value);
          const n = Number(e.target.value);
          if (e.target.value.trim() && Number.isInteger(n) && n >= 1)
            set({ year: joinYear(n, split.before) });
        }}
        className="w-[5.5rem]"
      />
      <Select
        aria-label={`${label}: era`}
        value={split.before ? 'before' : 'after'}
        onChange={(e) => set({ year: joinYear(split.n, e.target.value === 'before') })}
        className="w-auto"
      >
        <option value="after">{calendar.eraAbbr || 'Era'}</option>
        <option value="before">{calendar.beforeAbbr || 'Before era'}</option>
      </Select>
    </fieldset>
  );
}
