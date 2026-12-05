import { describe, expect, it } from 'vitest';
import type { Entry } from './types.js';
import {
  DEFAULT_CALENDAR,
  continuityIssues,
  eventSpan,
  formatDate,
  formatRange,
  fromDay,
  toDay,
  yearLength,
  type CalendarDef,
} from './timeline.js';

const cal: CalendarDef = {
  months: [
    { name: 'Ice', days: 10 },
    { name: 'Flame', days: 20 },
  ],
  eraName: 'Age of Tides',
  eraAbbr: 'AT',
  beforeAbbr: 'BT',
  epoch: 0,
};

describe('calendar math', () => {
  it('converts dates to day numbers and back, including before the era', () => {
    expect(toDay(cal, { year: 1, month: 1, day: 1 })).toBe(0);
    expect(toDay(cal, { year: 1, month: 2, day: 1 })).toBe(10);
    expect(toDay(cal, { year: 2, month: 1, day: 1 })).toBe(30);
    expect(toDay(cal, { year: 0, month: 2, day: 20 })).toBe(-1);
    for (const day of [-1000, -31, -30, -1, 0, 1, 29, 30, 9999]) {
      expect(toDay(cal, fromDay(cal, day))).toBe(day);
    }
  });

  it('clamps impossible months and days', () => {
    expect(toDay(cal, { year: 1, month: 9, day: 99 })).toBe(29);
    expect(toDay(cal, { year: 1, month: 0, day: 0 })).toBe(0);
  });

  it('formats dates with eras', () => {
    expect(formatDate(cal, 12)).toBe('3 Flame, 1 AT');
    expect(formatDate(cal, 12, 'month')).toBe('Flame, 1 AT');
    expect(formatDate(cal, -1, 'year')).toBe('1 BT');
    expect(formatDate(cal, -31, 'year')).toBe('2 BT');
    expect(formatRange(cal, 0, 45, 'year')).toBe('1 AT to 2 AT');
  });

  it('places the same moment in two calendars through their epochs', () => {
    const elven: CalendarDef = { ...cal, eraAbbr: 'ER', epoch: -300 }; // year 1 ER began 10 of our years earlier
    const moment = toDay(cal, { year: 5, month: 1, day: 1 });
    expect(fromDay(elven, moment).year).toBe(15);
  });

  it('widens year and month precision to the whole period', () => {
    expect(eventSpan(cal, 12, null, 'month')).toEqual([10, 29]);
    expect(eventSpan(cal, 12, null, 'year')).toEqual([0, 29]);
    expect(eventSpan(cal, 12, 40, 'day')).toEqual([12, 40]);
  });

  it('ships a sensible default calendar', () => {
    expect(yearLength(DEFAULT_CALENDAR)).toBe(365);
  });
});

const ev = (id: string, name: string, fields: Record<string, unknown>): Entry => ({
  id,
  name,
  type: 'timeline-event',
  aliases: [],
  summary: '',
  fields,
  image: null,
  tags: [],
  parentId: null,
  createdAt: '',
  updatedAt: '',
});

describe('continuity', () => {
  const names = (id: string) =>
    ({ ys: 'Ysolde', city: 'Caer Linnet', keep: 'Marrow Keep' })[id] ?? id;

  it('flags acting before birth and after death', () => {
    const issues = continuityIssues(
      cal,
      [
        ev('b', 'Ysolde is born', { kind: 'Birth', start: 100, participants: ['ys'] }),
        ev('d', 'Ysolde drowns', { kind: 'Death', start: 500, participants: ['ys'] }),
        ev('early', 'The Siege', { start: 50, participants: ['ys'] }),
        ev('late', 'The Coronation', { start: 900, participants: ['ys'] }),
        ev('ok', 'The Wedding', { start: 300, participants: ['ys'] }),
      ],
      names,
    );
    expect(issues.map((i) => i.message)).toEqual([
      'Ysolde takes part in The Siege before being born.',
      'Ysolde takes part in The Coronation after dying.',
    ]);
  });

  it('flags being in two places at once, but not with vague dates', () => {
    const issues = continuityIssues(
      cal,
      [
        ev('a', 'The bells', { start: 10, end: 12, participants: ['ys'], places: ['city'] }),
        ev('b', 'The escape', { start: 12, participants: ['ys'], places: ['keep'] }),
        ev('c', 'The feast', {
          start: 10,
          precision: 'year',
          participants: ['ys'],
          places: ['keep'],
        }),
      ],
      names,
    );
    expect(issues.map((i) => i.message)).toEqual([
      'Ysolde is at The bells and The escape at the same time, in different places.',
    ]);
  });

  it('flags events that end before they start, and scenes told out of order as info', () => {
    const issues = continuityIssues(
      cal,
      [
        ev('x', 'Backwards', { start: 10, end: 5, scenes: ['s2'] }),
        ev('y', 'Later', { start: 50, scenes: ['s1'] }),
      ],
      names,
      ['s1', 's2'],
    );
    expect(issues.map((i) => [i.level, i.id])).toEqual([
      ['warning', 'order-x'],
      ['info', 'told-s2'],
    ]);
  });

  it('ignores undated events', () => {
    expect(continuityIssues(cal, [ev('u', 'Someday', { participants: ['ys'] })], names)).toEqual(
      [],
    );
  });
});
