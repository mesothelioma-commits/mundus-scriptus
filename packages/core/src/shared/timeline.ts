import { z } from 'zod';
import type { Entry, EntryTemplate } from './types.js';

/**
 * Timelines. Every date is stored as an absolute day number (an integer that can be
 * negative), so events sort correctly and the same moment can be shown in any calendar.
 * A calendar maps day numbers to years, months and days through its `epoch`: the absolute
 * day on which its year 1, month 1, day 1 falls.
 */

export const TIMELINE_EVENT = 'timeline-event';

export const calendarDefSchema = z.object({
  months: z
    .array(
      z.object({ name: z.string().trim().min(1).max(40), days: z.number().int().min(1).max(1000) }),
    )
    .min(1, 'A calendar needs at least one month')
    .max(100),
  /** Name of the counting era, e.g. "Age of Tides" shown as "AT". */
  eraName: z.string().trim().max(60).default(''),
  eraAbbr: z.string().trim().max(12).default(''),
  /** How years before year 1 are labelled, e.g. "BT" for "before the Tides". */
  beforeAbbr: z.string().trim().max(12).default(''),
  epoch: z.number().int().default(0),
});

export type CalendarDef = z.infer<typeof calendarDefSchema>;

export interface Calendar {
  id: string;
  name: string;
  def: CalendarDef;
  position: number;
  createdAt: string;
  updatedAt: string;
}

export const calendarInput = z.object({
  name: z.string().trim().min(1).max(80),
  def: calendarDefSchema,
});

export const DEFAULT_CALENDAR: CalendarDef = {
  months: [
    { name: 'Deepwinter', days: 30 },
    { name: 'Thaw', days: 30 },
    { name: 'Seedtime', days: 31 },
    { name: 'Rains', days: 30 },
    { name: 'Bloom', days: 31 },
    { name: 'Highsun', days: 30 },
    { name: 'Midsummer', days: 31 },
    { name: 'Harvest', days: 30 },
    { name: 'Leaffall', days: 30 },
    { name: 'Mists', days: 31 },
    { name: 'Frost', days: 30 },
    { name: 'Longnight', days: 31 },
  ],
  eraName: 'Common Era',
  eraAbbr: 'CE',
  beforeAbbr: 'BCE',
  epoch: 0,
};

export type Precision = 'year' | 'month' | 'day';

export interface CalendarDate {
  /** Year 1 is the first year of the era; 0 is the year before it, and so on. */
  year: number;
  /** 1-based. */
  month: number;
  /** 1-based. */
  day: number;
}

export const yearLength = (c: CalendarDef) => c.months.reduce((n, m) => n + m.days, 0);

/** Calendar date to absolute day number. Out-of-range months and days are clamped. */
export function toDay(c: CalendarDef, d: CalendarDate): number {
  const month = Math.min(Math.max(1, Math.trunc(d.month)), c.months.length);
  const day = Math.min(Math.max(1, Math.trunc(d.day)), c.months[month - 1]!.days);
  let before = 0;
  for (let i = 0; i < month - 1; i++) before += c.months[i]!.days;
  return c.epoch + (Math.trunc(d.year) - 1) * yearLength(c) + before + (day - 1);
}

/** Absolute day number to a date in this calendar. */
export function fromDay(c: CalendarDef, absolute: number): CalendarDate {
  const len = yearLength(c);
  const offset = Math.trunc(absolute) - c.epoch;
  const yearIndex = Math.floor(offset / len);
  let rest = offset - yearIndex * len;
  let month = 1;
  for (const m of c.months) {
    if (rest < m.days) break;
    rest -= m.days;
    month++;
  }
  return { year: yearIndex + 1, month, day: rest + 1 };
}

/** "34 AT", "12 BT" (year 0 is shown as 1 before the era, -1 as 2 before, and so on). */
export function formatYear(c: CalendarDef, year: number): string {
  if (year >= 1) return c.eraAbbr ? `${year} ${c.eraAbbr}` : String(year);
  const before = 1 - year;
  return c.beforeAbbr ? `${before} ${c.beforeAbbr}` : String(year);
}

export function formatDate(c: CalendarDef, absolute: number, precision: Precision = 'day'): string {
  const d = fromDay(c, absolute);
  const year = formatYear(c, d.year);
  const month = c.months[d.month - 1]?.name ?? `Month ${d.month}`;
  if (precision === 'year') return year;
  if (precision === 'month') return `${month}, ${year}`;
  return `${d.day} ${month}, ${year}`;
}

export function formatRange(
  c: CalendarDef,
  start: number,
  end: number | null,
  precision: Precision = 'day',
): string {
  if (end === null || end === start) return formatDate(c, start, precision);
  return `${formatDate(c, start, precision)} to ${formatDate(c, end, precision)}`;
}

/** Days covered by an event at its precision: a year-precision event spans its whole year. */
export function eventSpan(
  c: CalendarDef,
  start: number,
  end: number | null,
  precision: Precision,
): [number, number] {
  const last = end ?? start;
  if (precision === 'day') return [start, last];
  const s = fromDay(c, start);
  const e = fromDay(c, last);
  if (precision === 'month') {
    return [toDay(c, { ...s, day: 1 }), toDay(c, { ...e, day: c.months[e.month - 1]!.days })];
  }
  return [
    toDay(c, { year: s.year, month: 1, day: 1 }),
    toDay(c, { year: e.year + 1, month: 1, day: 1 }) - 1,
  ];
}

// Events

export const EVENT_KINDS = [
  'Event',
  'Birth',
  'Death',
  'Battle',
  'Founding',
  'Discovery',
  'Journey',
  'Meeting',
  'Ceremony',
  'Disaster',
] as const;
export type EventKind = (typeof EVENT_KINDS)[number];

export const SIGNIFICANCE = ['Minor', 'Notable', 'Major', 'World-changing'] as const;

/** Timeline data kept in an event entry's fields. */
export interface EventData {
  start: number | null;
  end: number | null;
  precision: Precision;
  kind: EventKind;
  lane: string;
  participants: string[];
  places: string[];
  scenes: string[];
  significance: string | null;
}

export function eventData(e: Entry): EventData {
  const f = e.fields;
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.trunc(v) : null);
  const list = (v: unknown) =>
    Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  const precision = f.precision === 'year' || f.precision === 'month' ? f.precision : 'day';
  return {
    start: num(f.start),
    end: num(f.end),
    precision,
    kind: (EVENT_KINDS as readonly string[]).includes(f.kind as string)
      ? (f.kind as EventKind)
      : 'Event',
    lane: typeof f.lane === 'string' && f.lane.trim() ? f.lane : 'History',
    participants: list(f.participants),
    places: list(f.places),
    scenes: list(f.scenes),
    significance: typeof f.significance === 'string' ? f.significance : null,
  };
}

export const EVENT_TEMPLATE: Omit<EntryTemplate, 'position' | 'builtIn'> = {
  type: TIMELINE_EVENT,
  label: 'Event',
  plural: 'Events',
  shape: 'diamond',
  nestable: true,
  fields: [
    { key: 'kind', label: 'Kind of event', kind: 'select', options: [...EVENT_KINDS] },
    { key: 'significance', label: 'Significance', kind: 'select', options: [...SIGNIFICANCE] },
    { key: 'participants', label: 'Who was there', kind: 'entries' },
    { key: 'places', label: 'Where', kind: 'entries' },
    { key: 'causes', label: 'Causes', kind: 'longtext' },
    { key: 'consequences', label: 'Consequences', kind: 'longtext' },
  ],
};

// Continuity

export interface ContinuityIssue {
  id: string;
  level: 'warning' | 'info';
  message: string;
  eventIds: string[];
}

/**
 * Timeline problems readers tend to catch: people acting after their death or before their
 * birth, being in two places at once, events ending before they start, and scenes told out
 * of story order (often deliberate, so only informational).
 */
export function continuityIssues(
  c: CalendarDef,
  events: Entry[],
  names: (id: string) => string,
  sceneOrder: string[] = [],
): ContinuityIssue[] {
  const issues: ContinuityIssue[] = [];
  const dated = events
    .map((e) => ({ e, d: eventData(e) }))
    .filter((x): x is { e: Entry; d: EventData & { start: number } } => x.d.start !== null)
    .map((x) => ({ ...x, span: eventSpan(c, x.d.start, x.d.end, x.d.precision) }));

  for (const { e, d } of dated) {
    if (d.end !== null && d.end < d.start) {
      issues.push({
        id: `order-${e.id}`,
        level: 'warning',
        message: `${e.name} ends before it begins.`,
        eventIds: [e.id],
      });
    }
  }

  // Life spans from Birth and Death events.
  const birth = new Map<string, { at: number; event: Entry }>();
  const death = new Map<string, { at: number; event: Entry }>();
  for (const { e, d, span } of dated) {
    for (const p of d.participants) {
      if (d.kind === 'Birth' && (!birth.has(p) || span[0] < birth.get(p)!.at))
        birth.set(p, { at: span[0], event: e });
      if (d.kind === 'Death' && (!death.has(p) || span[1] > death.get(p)!.at))
        death.set(p, { at: span[1], event: e });
    }
  }
  for (const { e, d, span } of dated) {
    if (d.kind === 'Birth' || d.kind === 'Death') continue;
    for (const p of d.participants) {
      const b = birth.get(p);
      const dd = death.get(p);
      if (b && span[1] < b.at) {
        issues.push({
          id: `before-birth-${e.id}-${p}`,
          level: 'warning',
          message: `${names(p)} takes part in ${e.name} before being born.`,
          eventIds: [e.id, b.event.id],
        });
      }
      if (dd && span[0] > dd.at) {
        issues.push({
          id: `after-death-${e.id}-${p}`,
          level: 'warning',
          message: `${names(p)} takes part in ${e.name} after dying.`,
          eventIds: [e.id, dd.event.id],
        });
      }
    }
  }

  // Two places at once: same person, overlapping day-precise events, different places.
  const precise = dated.filter((x) => x.d.precision === 'day' && x.d.places.length > 0);
  for (let i = 0; i < precise.length; i++) {
    for (let j = i + 1; j < precise.length; j++) {
      const a = precise[i]!;
      const b = precise[j]!;
      if (a.span[0] > b.span[1] || b.span[0] > a.span[1]) continue;
      if (a.d.places.some((p) => b.d.places.includes(p))) continue;
      for (const p of a.d.participants) {
        if (b.d.participants.includes(p)) {
          issues.push({
            id: `twice-${a.e.id}-${b.e.id}-${p}`,
            level: 'warning',
            message: `${names(p)} is at ${a.e.name} and ${b.e.name} at the same time, in different places.`,
            eventIds: [a.e.id, b.e.id],
          });
        }
      }
    }
  }

  // Scenes told out of story order.
  if (sceneOrder.length) {
    const sceneTime = new Map<string, { at: number; event: Entry }>();
    for (const { e, span } of dated) {
      for (const s of eventData(e).scenes) {
        if (!sceneTime.has(s) || span[0] < sceneTime.get(s)!.at)
          sceneTime.set(s, { at: span[0], event: e });
      }
    }
    const told = sceneOrder.filter((s) => sceneTime.has(s));
    for (let i = 1; i < told.length; i++) {
      const prev = sceneTime.get(told[i - 1]!)!;
      const cur = sceneTime.get(told[i]!)!;
      if (cur.at < prev.at) {
        issues.push({
          id: `told-${told[i]}`,
          level: 'info',
          message: `A scene about ${cur.event.name} comes after one about ${prev.event.name}, which happens later. Fine for a flashback.`,
          eventIds: [cur.event.id, prev.event.id],
        });
      }
    }
  }
  return issues;
}
