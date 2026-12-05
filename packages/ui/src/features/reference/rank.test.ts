import { describe, expect, it, vi } from 'vitest';

// The ranking helper lives next to React code; stub the modules it pulls in at import time.
vi.mock('@/lib/queries', () => ({}));
vi.mock('@/app/store', () => ({}));
vi.mock('./EntityOverlay', () => ({}));

const { rankEntries } = await import('./useEntityExtensions');

const e = (id: string, name: string, aliases: string[] = []) => ({
  id,
  name,
  aliases,
  type: 'character',
  summary: '',
  fields: {},
  image: null,
  tags: [],
  parentId: null,
  createdAt: '',
  updatedAt: '',
});

describe('rankEntries', () => {
  const list = [
    e('1', 'Caer Linnet'),
    e('2', 'Ysolde Varr', ['The Tide-reader']),
    e('3', 'Lin'),
    e('4', 'Marlin'),
  ];

  it('puts exact and prefix matches first', () => {
    expect(rankEntries(list, 'lin').map((x) => x.name)).toEqual(['Lin', 'Caer Linnet', 'Marlin']);
  });

  it('matches aliases and later words', () => {
    expect(rankEntries(list, 'tide').map((x) => x.id)).toEqual(['2']);
    expect(rankEntries(list, 'varr').map((x) => x.id)).toEqual(['2']);
  });

  it('returns the first entries for an empty query', () => {
    expect(rankEntries(list, '', 2)).toHaveLength(2);
  });
});
