import { describe, expect, it } from 'vitest';
import { tempWorld } from '../test/helpers.js';
import { GOVERNMENT_ARCHETYPES, OFFICE } from '../shared/government.js';
import { NotFoundError } from '../errors.js';

describe('governments', () => {
  it('builds a government from a starting form, with offices in a hierarchy', () => {
    const w = tempWorld('fantasy');
    const gov = w.governments.createGovernment('The Brine Court', 'feudal');
    expect(gov.fields.system).toBe('Feudal monarchy');
    const { offices } = w.governments.detail(gov.id);
    const monarch = offices.find((o) => o.name === 'Monarch')!;
    expect(monarch.parentId).toBe(gov.id);
    expect(
      offices
        .filter((o) => o.parentId === monarch.id)
        .map((o) => o.name)
        .sort(),
    ).toEqual(['Great Lords', 'High Priest', 'Lord Chancellor', 'Lord Marshal', 'Lord Treasurer']);
  });

  it('every starting form can be created', () => {
    const w = tempWorld('blank');
    for (const a of GOVERNMENT_ARCHETYPES) w.governments.createGovernment(a.label, a.id);
    expect(w.governments.governments()).toHaveLength(GOVERNMENT_ARCHETYPES.length);
  });

  it('finds offices at any depth but not other entries nested under them', () => {
    const w = tempWorld('fantasy');
    const gov = w.governments.createGovernment('Council', 'council');
    const speaker = w.governments
      .detail(gov.id)
      .offices.find((o) => o.name === 'Speaker of the Council')!;
    w.codex.createEntry({ type: OFFICE, name: 'Deputy Speaker', parentId: speaker.id });
    w.codex.createEntry({ type: 'lore', name: 'A note', parentId: speaker.id });
    const names = w.governments.detail(gov.id).offices.map((o) => o.name);
    expect(names).toContain('Deputy Speaker');
    expect(names).not.toContain('A note');
  });

  it('deletes a government with all of its offices', () => {
    const w = tempWorld('fantasy');
    const gov = w.governments.createGovernment('Gone', 'empire');
    w.governments.deleteGovernment(gov.id);
    expect(w.codex.entries({ type: OFFICE })).toEqual([]);
    expect(() => w.governments.detail(gov.id)).toThrow(NotFoundError);
  });
});
