import { describe, expect, it } from 'vitest';
import { tempWorld } from '../test/helpers.js';
import { ConflictError } from '../errors.js';
import { FamilyGraph, TREE_SIZE, layoutFamily } from '../shared/family.js';
import type { WorldHandle } from '../world/world.js';

const person = (w: WorldHandle, name: string) =>
  w.codex.createEntry({ type: 'character', name }).id;

describe('family trees', () => {
  it('links parents and partners, and works out children and siblings', () => {
    const w = tempWorld('fantasy');
    const ada = person(w, 'Ada Quill');
    const bram = person(w, 'Bram Quill');
    w.family.setPartners(ada, bram, 'Married');
    const cara = w.family.addRelative(
      ada,
      'child',
      { name: 'Cara Quill' },
      { withPartnerId: bram },
    );
    const dov = w.family.addRelative(cara.id, 'sibling', { name: 'Dov Quill' });
    const eli = person(w, 'Eli Marsh');
    w.family.setParent(eli, ada, 'Birth'); // Ada's child with someone else

    const g = new FamilyGraph(w.codex.entries());
    expect(g.partnersOf(bram).map((p) => p.entryId)).toEqual([ada]);
    expect(
      g
        .childrenOf(ada)
        .map((c) => c.entryId)
        .sort(),
    ).toEqual([cara.id, dov.id, eli].sort());
    expect(g.siblingsOf(cara.id)).toEqual(
      expect.arrayContaining([
        { entryId: dov.id, half: false },
        { entryId: eli, half: true },
      ]),
    );
    expect(g.groups()).toEqual([
      expect.objectContaining({ name: 'The Quill family', people: expect.any(Array) }),
    ]);
    expect(g.groups()[0]!.people).toHaveLength(5);
  });

  it('refuses to make anyone their own ancestor, and siblings without parents', () => {
    const w = tempWorld('fantasy');
    const a = person(w, 'A');
    const b = person(w, 'B');
    const c = person(w, 'C');
    w.family.setParent(b, a);
    w.family.setParent(c, b);
    expect(() => w.family.setParent(a, c)).toThrow(ConflictError);
    expect(() => w.family.setParent(a, a)).toThrow(ConflictError);
    expect(() => w.family.addRelative(a, 'sibling', { name: 'X' })).toThrow(/parent/);
  });

  it('removes links from both partners', () => {
    const w = tempWorld('fantasy');
    const a = person(w, 'A');
    const b = person(w, 'B');
    w.family.setPartners(a, b, 'Divorced');
    w.family.removePartners(b, a);
    const g = new FamilyGraph(w.codex.entries());
    expect(g.partnersOf(a)).toEqual([]);
    expect(g.partnersOf(b)).toEqual([]);
  });

  it('lays generations out top to bottom without overlapping cards', () => {
    const w = tempWorld('fantasy');
    const gp1 = person(w, 'Old Quill');
    const gp2 = person(w, 'Old Wren');
    w.family.setPartners(gp1, gp2);
    const kids = ['Ann', 'Ben', 'Cid'].map((n) =>
      w.family.addRelative(gp1, 'child', { name: n }, { withPartnerId: gp2 }),
    );
    // Ben marries in someone with no parents here; they have a child.
    const spouse = person(w, 'Dee Outsider');
    w.family.setPartners(kids[1]!.id, spouse);
    const grandchild = w.family.addRelative(
      kids[1]!.id,
      'child',
      { name: 'Fin' },
      { withPartnerId: spouse },
    );

    const g = new FamilyGraph(w.codex.entries());
    const people = g.familyOf(gp1);
    const layout = layoutFamily(g, people);
    const at = new Map(layout.nodes.map((n) => [n.id, n]));
    expect(at.get(gp1)!.gen).toBe(0);
    expect(at.get(kids[0]!.id)!.gen).toBe(1);
    expect(at.get(spouse)!.gen).toBe(1); // married in: level with their partner
    expect(at.get(grandchild.id)!.gen).toBe(2);
    // No two cards in a row overlap.
    for (const a of layout.nodes)
      for (const b of layout.nodes)
        if (a !== b && a.gen === b.gen)
          expect(Math.abs(a.x - b.x)).toBeGreaterThanOrEqual(TREE_SIZE.cardW);
    // Partners sit side by side.
    const rowOf = (gen: number) =>
      layout.nodes
        .filter((n) => n.gen === gen)
        .sort((a, b) => a.x - b.x)
        .map((n) => n.id);
    const row1 = rowOf(1);
    expect(Math.abs(row1.indexOf(kids[1]!.id) - row1.indexOf(spouse))).toBe(1);
    expect(layout.unions.map((u) => u.children.length).sort()).toEqual([1, 3]);
    expect(layout.unions.every((u) => u.partnered)).toBe(true);
  });
});
