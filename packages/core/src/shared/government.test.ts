import { describe, expect, it } from 'vitest';
import type { Entry } from './types.js';
import { currentHolder, governmentIssues, sortedTerms, type Term } from './government.js';

const entry = (
  id: string,
  name: string,
  type: string,
  fields: Record<string, unknown> = {},
  parentId: string | null = null,
): Entry => ({
  id,
  name,
  type,
  aliases: [],
  summary: '',
  fields,
  image: null,
  tags: [],
  parentId,
  createdAt: '',
  updatedAt: '',
});

const term = (id: string, holderId: string, from: number | null, to: number | null): Term => ({
  id,
  holderId,
  from,
  to,
  how: 'Inherited',
});
const names = (id: string) => ({ al: 'Aldric', ys: 'Ysolde', bo: 'Bors' })[id] ?? id;

describe('office holders', () => {
  it('sorts terms and finds the current holder', () => {
    const office = entry('o', 'Monarch', 'office', {
      holders: [term('2', 'ys', 300, null), term('1', 'al', 100, 300), term('3', 'bo', null, null)],
    });
    expect(sortedTerms(office).map((t) => t.id)).toEqual(['1', '2', '3']);
    expect(currentHolder(office)?.holderId).toBe('bo');
  });
});

describe('government issues', () => {
  const gov = entry('g', 'The Brine Court', 'government', { successionLine: ['ys', 'bo'] });
  const death = entry('d', 'Bors falls', 'timeline-event', {
    kind: 'Death',
    start: 250,
    participants: ['bo'],
  });

  it('finds vacancies, overlaps, the dead in office and dead heirs', () => {
    const monarch = entry(
      'm',
      'Monarch',
      'office',
      { holders: [term('1', 'al', 100, 320), term('2', 'ys', 300, null)] },
      'g',
    );
    const marshal = entry(
      'ma',
      'Marshal',
      'office',
      { holders: [term('3', 'bo', 200, null)] },
      'm',
    );
    const steward = entry('s', 'Steward', 'office', {}, 'm');
    const ids = governmentIssues(
      { government: gov, offices: [monarch, marshal, steward] },
      [death],
      names,
    ).map((i) => i.id);
    expect(ids).toEqual(['overlap-m-2', 'dead-ma-3', 'vacant-s', 'heir-bo']);
  });

  it('allows several holders at once for councils', () => {
    const council = entry(
      'c',
      'Council',
      'office',
      { seats: 5, holders: [term('1', 'al', 100, null), term('2', 'ys', 100, null)] },
      'g',
    );
    expect(
      governmentIssues(
        { government: entry('g', 'G', 'government'), offices: [council] },
        [],
        names,
      ),
    ).toEqual([]);
  });

  it('notices a government with nobody at the top', () => {
    const top = entry('t', 'Crown', 'office', { holders: [term('1', 'al', 1, 50)] }, 'g');
    const ids = governmentIssues(
      { government: entry('g', 'G', 'government'), offices: [top] },
      [],
      names,
    ).map((i) => i.id);
    expect(ids).toEqual(['no-head']);
    expect(
      governmentIssues({ government: entry('g', 'G', 'government'), offices: [] }, [], names).map(
        (i) => i.id,
      ),
    ).toEqual(['no-offices']);
  });
});
