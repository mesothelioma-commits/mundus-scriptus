import { describe, expect, it } from 'vitest';
import { tempWorld } from '../test/helpers.js';
import { MAGIC_ABILITY, MAGIC_ARCHETYPES, MAGIC_SCHOOL, MAGIC_SYSTEM } from '../shared/magic.js';
import { NotFoundError } from '../errors.js';

describe('magic systems', () => {
  it('adds the magic entry types on demand, once', () => {
    const w = tempWorld('blank');
    w.magic.ensureTypes();
    w.magic.ensureTypes();
    const types = w.codex.templates().map((t) => t.type);
    expect(types.filter((t) => t.startsWith('magic-'))).toEqual([
      MAGIC_SYSTEM,
      MAGIC_SCHOOL,
      MAGIC_ABILITY,
    ]);
  });

  it('builds a system from an archetype with schools, abilities, rules and links', () => {
    const w = tempWorld('fantasy');
    const system = w.magic.createSystem('The Elemental Arts', 'elemental');
    const d = w.magic.detail(system.id);
    expect(d.schools.map((s) => s.name).sort()).toEqual([
      'Aeromancy',
      'Geomancy',
      'Hydromancy',
      'Pyromancy',
    ]);
    expect(d.abilities.map((a) => a.name).sort()).toEqual(['Kindle', 'Still the waves']);
    expect(d.links.map((l) => l.label).sort()).toEqual(['complements', 'opposes', 'opposes']);
    expect((system.fields.rules as unknown[]).length).toBe(2);
    expect(system.fields.hardness).toBe('Mostly hard');
  });

  it('every archetype can be created', () => {
    const w = tempWorld('scifi');
    for (const a of MAGIC_ARCHETYPES)
      expect(() => w.magic.createSystem(a.label, a.id)).not.toThrow();
    expect(w.magic.systems()).toHaveLength(MAGIC_ARCHETYPES.length);
  });

  it('finds sub-schools and their abilities, and rules through search', () => {
    const w = tempWorld('blank');
    const system = w.magic.createSystem('Runes', 'runic');
    const ward = w.magic.detail(system.id).schools.find((s) => s.name === 'Wardcraft')!;
    const sub = w.codex.createEntry({ type: MAGIC_SCHOOL, name: 'Blood wards', parentId: ward.id });
    w.codex.createEntry({ type: MAGIC_ABILITY, name: 'Red seal', parentId: sub.id });
    const d = w.magic.detail(system.id);
    expect(d.schools.map((s) => s.name)).toContain('Blood wards');
    expect(d.abilities.map((a) => a.name)).toContain('Red seal');
    expect(w.search('compels').map((h) => h.title)).toContain('Runes');
  });

  it('deletes a system with everything in it', () => {
    const w = tempWorld('blank');
    const system = w.magic.createSystem('Gone', 'elemental');
    w.magic.deleteSystem(system.id);
    expect(w.codex.entries().filter((e) => e.type.startsWith('magic-'))).toEqual([]);
    expect(() => w.magic.detail(system.id)).toThrow(NotFoundError);
  });
});
