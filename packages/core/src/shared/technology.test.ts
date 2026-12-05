import { describe, expect, it } from 'vitest';
import type { Entry } from './types.js';
import { defaultEras, techCycles, techDepths, techIssues, techStarter } from './technology.js';

const tech = (id: string, fields: Record<string, unknown> = {}): Entry => ({
  id,
  name: id,
  type: 'technology',
  aliases: [],
  summary: '',
  fields,
  image: null,
  tags: [],
  parentId: null,
  createdAt: '',
  updatedAt: '',
});

describe('tech tree layout', () => {
  it('places each technology one step after its deepest prerequisite', () => {
    const d = techDepths([
      tech('bronze'),
      tech('iron', { prerequisites: ['bronze'] }),
      tech('steel', { prerequisites: ['iron', 'bronze'] }),
      tech('writing'),
    ]);
    expect(Object.fromEntries(d)).toEqual({ bronze: 0, iron: 1, steel: 2, writing: 0 });
  });

  it('survives loops and missing prerequisites', () => {
    const d = techDepths([
      tech('a', { prerequisites: ['b'] }),
      tech('b', { prerequisites: ['a'] }),
      tech('c', { prerequisites: ['gone'] }),
    ]);
    expect(d.get('c')).toBe(0);
    expect(d.size).toBe(3);
  });
});

describe('tech cycles', () => {
  it('finds each loop once', () => {
    const cycles = techCycles([
      tech('a', { prerequisites: ['b'] }),
      tech('b', { prerequisites: ['c'] }),
      tech('c', { prerequisites: ['a'] }),
      tech('d', { prerequisites: ['a'] }),
    ]);
    expect(cycles).toHaveLength(1);
    expect([...cycles[0]!].sort()).toEqual(['a', 'b', 'c']);
  });
});

describe('tech issues', () => {
  const eras = defaultEras('fantasy');
  it('finds anachronisms and holders missing prerequisites', () => {
    const issues = techIssues(
      [
        tech('iron', { era: 'era-3', discovered: 1000, status: 'Lost', heldBy: ['court'] }),
        tech('steel', {
          era: 'era-2',
          discovered: 500,
          status: 'Common',
          prerequisites: ['iron'],
          heldBy: ['court', 'guild'],
        }),
      ],
      eras,
      (id) => id,
    ).map((i) => i.id);
    expect(issues).toEqual([
      'early-steel-iron',
      'era-steel-iron',
      'lost-steel-iron',
      'holder-steel-guild',
    ]);
  });

  it('reports loops', () => {
    const issues = techIssues(
      [tech('a', { prerequisites: ['b'] }), tech('b', { prerequisites: ['a'] })],
      [],
      (id) => id,
    );
    expect(issues.map((i) => i.message)).toEqual([
      'These depend on each other in a loop: a → b → a.',
    ]);
  });
});

describe('starter trees', () => {
  it('only name prerequisites that exist in the same tree, in valid eras', () => {
    for (const g of ['fantasy', 'scifi', 'modern', 'blank'] as const) {
      const starter = techStarter(g);
      const names = new Set(starter.map((s) => s[0]));
      for (const [name, , era, prereqs] of starter) {
        expect(era, `${g}: ${name}`).toBeLessThan(defaultEras(g).length);
        for (const p of prereqs) expect(names.has(p), `${g}: ${name} needs ${p}`).toBe(true);
      }
    }
  });
});
