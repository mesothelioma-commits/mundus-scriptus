import { describe, expect, it } from 'vitest';
import type { Entry } from './types.js';
import { servicesFor, settlementIssues, sizeCategory, typicalBusinesses } from './settlement.js';

const entry = (fields: Record<string, unknown> = {}): Entry => ({
  id: 's',
  name: 'Caer Linnet',
  type: 'settlement',
  aliases: [],
  summary: '',
  fields,
  image: null,
  tags: [],
  parentId: null,
  createdAt: '',
  updatedAt: '',
});

describe('settlement size', () => {
  it('names sizes by population', () => {
    expect(sizeCategory(12)).toBe('Thorp');
    expect(sizeCategory(450)).toBe('Village');
    expect(sizeCategory(3000)).toBe('Town');
    expect(sizeCategory(41000)).toBe('Large city');
    expect(sizeCategory(2_000_000)).toBe('Metropolis');
    expect(sizeCategory(null)).toBeNull();
  });
});

describe('typical businesses', () => {
  it('scales trades with population and leaves out the rare ones', () => {
    const town = typicalBusinesses('fantasy', 4000);
    expect(town.find((t) => t.name === 'Taverns')?.count).toBe(10);
    expect(town.find((t) => t.name === 'Booksellers')?.count).toBe(1);
    expect(
      typicalBusinesses('fantasy', 2500).find((t) => t.name === 'Booksellers'),
    ).toBeUndefined();
    expect(town[0]!.count).toBeGreaterThanOrEqual(town.at(-1)!.count);
    expect(typicalBusinesses('scifi', 3000).map((t) => t.name)).toContain('Cantinas');
    expect(typicalBusinesses('fantasy', 50)).toEqual([]);
  });
});

describe('settlement issues', () => {
  it('flags missing population and shares that do not add up', () => {
    const ids = settlementIssues(
      entry({
        groups: [
          { id: 'a', name: 'Humans', share: 70 },
          { id: 'b', name: 'Selkies', share: 20 },
        ],
      }),
      [],
      'fantasy',
    ).map((i) => i.id);
    expect(ids).toEqual(['population', 'shares']);
  });

  it('expects districts and the usual services in a city', () => {
    const issues = settlementIssues(
      entry({ population: 15000, services: ['Market'] }),
      [],
      'fantasy',
    );
    expect(issues.map((i) => i.id)).toEqual(['districts', 'services']);
    const missing = issues.find((i) => i.id === 'services')!.message;
    expect(missing).toContain('inn');
    expect(missing).not.toContain('market');
    expect(missing).not.toContain('arena');
    expect(missing).not.toContain('docks');
  });

  it('is satisfied by a complete village', () => {
    const all = servicesFor('fantasy').map((s) => s.name);
    expect(settlementIssues(entry({ population: 400, services: all }), [], 'fantasy')).toEqual([]);
  });
});
