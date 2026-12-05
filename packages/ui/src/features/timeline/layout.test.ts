import { describe, expect, it } from 'vitest';
import type { CalendarDef, Entry } from '@wb/core/shared';
import { axisTicks, layoutLanes } from './layout';

const cal: CalendarDef = {
  months: [
    { name: 'Ice', days: 10 },
    { name: 'Flame', days: 20 },
  ],
  eraName: '',
  eraAbbr: 'AT',
  beforeAbbr: 'BT',
  epoch: 0,
};

const ev = (id: string, fields: Record<string, unknown>): Entry => ({
  id,
  name: id,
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

describe('timeline layout', () => {
  it('groups events into lanes and stacks overlapping ones', () => {
    const lanes = layoutLanes(
      cal,
      [
        ev('a', { start: 0, lane: 'Plot' }),
        ev('b', { start: 1, lane: 'Plot' }),
        ev('c', { start: 500, lane: 'Plot' }),
        ev('d', { start: 5 }),
        ev('undated', {}),
      ],
      10,
      ['Plot'],
    );
    expect(lanes.map((l) => l.name)).toEqual(['Plot', 'History']);
    const plot = lanes[0]!;
    expect(plot.events.map((e) => [e.entry.id, e.row])).toEqual([
      ['a', 0],
      ['b', 1],
      ['c', 0],
    ]);
    expect(plot.rows).toBe(2);
  });

  it('uses month ticks when zoomed in and year steps when zoomed out', () => {
    const near = axisTicks(cal, 0, 59, 10);
    expect(near.map((t) => t.label)).toEqual(['Ice 1 AT', 'Flame', 'Ice 2 AT', 'Flame']);
    const far = axisTicks(cal, -300, 3000, 0.1);
    expect(
      far.every((t, i) => i === 0 || t.day - far[i - 1]!.day === far[1]!.day - far[0]!.day),
    ).toBe(true);
    // Labels stay at least 90px apart at this zoom.
    expect((far[1]!.day - far[0]!.day) * 0.1).toBeGreaterThanOrEqual(90);
    expect(far.length).toBeGreaterThanOrEqual(3);
  });
});
