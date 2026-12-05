import { describe, expect, it } from 'vitest';
import { createNameMatcher, linkedEntryCounts, sceneMentions } from './names.js';

const entries = [
  { id: 'ysolde', name: 'Ysolde Varr', aliases: ['Ysolde', 'the Tide-reader'] },
  { id: 'caer', name: 'Caer Linnet', aliases: [] },
  { id: 'caerKeep', name: 'Caer', aliases: [] },
  { id: 'rose', name: 'Rose', aliases: [] },
  { id: 'x', name: 'X', aliases: [] },
];

describe('name matcher', () => {
  const m = createNameMatcher(entries);

  it('finds names and aliases as whole words', () => {
    const text = 'Ysolde Varr walked to Caer Linnet. Ysolde smiled.';
    expect(m.find(text).map((x) => [x.entryId, x.text])).toEqual([
      ['ysolde', 'Ysolde Varr'],
      ['caer', 'Caer Linnet'],
      ['ysolde', 'Ysolde'],
    ]);
  });

  it('prefers the longest overlapping name', () => {
    expect(m.find('Caer Linnet and Caer.').map((x) => x.entryId)).toEqual(['caer', 'caerKeep']);
  });

  it('is case-sensitive and ignores partial words', () => {
    expect(m.find('a rose by Roseland')).toEqual([]);
    expect(m.find('Rose gave a rose')).toHaveLength(1);
  });

  it('handles possessives, punctuation, hyphens and line breaks inside names', () => {
    expect(m.find("Ysolde's cloak").map((x) => x.text)).toEqual(['Ysolde']);
    expect(m.find('"the Tide-reader," she said').map((x) => x.entryId)).toEqual(['ysolde']);
    expect(m.find('Caer\nLinnet').map((x) => x.entryId)).toEqual(['caer']);
  });

  it('ignores one-letter names and regex characters', () => {
    expect(m.find('X marks the spot')).toEqual([]);
    const tricky = createNameMatcher([{ id: 't', name: 'A.(b)*', aliases: [] }]);
    expect(tricky.find('see A.(b)* here')).toHaveLength(1);
    expect(tricky.find('see AXbbb here')).toHaveLength(0);
  });

  it('works with no names', () => {
    expect(createNameMatcher([]).find('anything')).toEqual([]);
  });
});

describe('scene mentions', () => {
  const doc = {
    type: 'doc',
    content: [
      {
        type: 'paragraph',
        content: [
          { type: 'entityLink', attrs: { id: 'ysolde', label: 'Ysolde' } },
          { type: 'text', text: ' met ' },
          { type: 'entityLink', attrs: { id: 'caer', label: 'the old city' } },
        ],
      },
    ],
  };

  it('counts linked entries', () => {
    expect(linkedEntryCounts(doc)).toEqual({ ysolde: 1, caer: 1 });
  });

  it('combines links and detected names without double counting', () => {
    const text = 'Ysolde met the old city. Later Ysolde left.';
    expect(sceneMentions(doc, text, createNameMatcher(entries))).toEqual({ ysolde: 2, caer: 1 });
  });
});
