import {
  eventData,
  eventSpan,
  formatYear,
  fromDay,
  toDay,
  yearLength,
  type CalendarDef,
  type EventData,
} from '@wb/core/shared';
import type { Entry } from '@wb/core/shared';

export interface PlacedEvent {
  entry: Entry;
  data: EventData & { start: number };
  /** Days covered, widened to the event's precision. */
  from: number;
  to: number;
  row: number;
}

export interface Lane {
  name: string;
  rows: number;
  events: PlacedEvent[];
}

/** Space a label needs on the chart, in pixels, so neighbors don't overlap. */
const LABEL_PX = 140;

/**
 * Group dated events into lanes, and stack events within a lane into rows so neither the
 * bars nor their labels overlap at the current zoom.
 */
export function layoutLanes(
  c: CalendarDef,
  events: Entry[],
  pxPerDay: number,
  laneOrder: string[] = [],
): Lane[] {
  const dated = events
    .map((entry) => ({ entry, data: eventData(entry) }))
    .filter(
      (x): x is { entry: Entry; data: EventData & { start: number } } => x.data.start !== null,
    )
    .map((x) => {
      const [from, to] = eventSpan(c, x.data.start, x.data.end, x.data.precision);
      return { ...x, from, to, row: 0 };
    })
    .sort((a, b) => a.from - b.from || a.entry.name.localeCompare(b.entry.name));

  const byLane = new Map<string, PlacedEvent[]>();
  for (const e of dated) byLane.set(e.data.lane, [...(byLane.get(e.data.lane) ?? []), e]);

  const names = [...byLane.keys()].sort((a, b) => {
    const ia = laneOrder.indexOf(a);
    const ib = laneOrder.indexOf(b);
    if (ia !== -1 || ib !== -1) return (ia === -1 ? Infinity : ia) - (ib === -1 ? Infinity : ib);
    return a.localeCompare(b);
  });

  return names.map((name) => {
    const rowEnds: number[] = []; // pixel x where each row is free again
    const placed = byLane.get(name)!.map((e) => {
      const x = e.from * pxPerDay;
      const width = Math.max((e.to - e.from + 1) * pxPerDay, LABEL_PX);
      let row = rowEnds.findIndex((end) => end <= x);
      if (row === -1) {
        row = rowEnds.length;
        rowEnds.push(0);
      }
      rowEnds[row] = x + width + 8;
      return { ...e, row };
    });
    return { name, rows: Math.max(1, rowEnds.length), events: placed };
  });
}

export interface Tick {
  day: number;
  label: string;
  major: boolean;
}

const NICE = [
  1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000, 10000, 20000, 50000, 100000,
];

/** Axis ticks between two day numbers: months when zoomed in, every N years when zoomed out. */
export function axisTicks(
  c: CalendarDef,
  fromDayN: number,
  toDayN: number,
  pxPerDay: number,
): Tick[] {
  const ticks: Tick[] = [];
  const yearPx = yearLength(c) * pxPerDay;
  const first = fromDay(c, fromDayN).year;
  const last = fromDay(c, toDayN).year + 1;

  if (yearPx >= 60 * c.months.length) {
    for (let y = first; y <= last; y++) {
      for (let m = 1; m <= c.months.length; m++) {
        const day = toDay(c, { year: y, month: m, day: 1 });
        if (day < fromDayN || day > toDayN) continue;
        ticks.push({
          day,
          label: m === 1 ? `${c.months[0]!.name} ${formatYear(c, y)}` : c.months[m - 1]!.name,
          major: m === 1,
        });
      }
    }
    return ticks;
  }

  const step = NICE.find((n) => n * yearPx >= 90) ?? NICE[NICE.length - 1]!;
  const start = Math.floor((first - 1) / step) * step + 1;
  for (let y = start; y <= last; y += step) {
    const day = toDay(c, { year: y, month: 1, day: 1 });
    if (day < fromDayN || day > toDayN) continue;
    ticks.push({ day, label: formatYear(c, y), major: (y - 1) % (step * 5) === 0 });
  }
  return ticks;
}
