import { describe, expect, it } from 'vitest';
import { tempWorld } from '../test/helpers.js';
import { DISTRICT, ESTABLISHMENT } from '../shared/settlement.js';
import { NotFoundError } from '../errors.js';

describe('settlement builder', () => {
  it('lists settlements of the world’s settlement type', () => {
    expect(tempWorld('fantasy').settlements.settlementType()).toBe('settlement');
    const modern = tempWorld('modern');
    modern.codex.createEntry({ type: 'place', name: 'Harbor Town' });
    expect(modern.settlements.settlements().map((s) => s.name)).toEqual(['Harbor Town']);
  });

  it('gathers districts and establishments at any depth, and nothing else', () => {
    const w = tempWorld('fantasy');
    w.settlements.ensureTypes();
    const city = w.codex.createEntry({ type: 'settlement', name: 'Caer Linnet' });
    const docks = w.codex.createEntry({
      type: DISTRICT,
      name: 'The Drowned Quarter',
      parentId: city.id,
    });
    w.codex.createEntry({ type: ESTABLISHMENT, name: 'The Gilded Gull', parentId: docks.id });
    w.codex.createEntry({ type: ESTABLISHMENT, name: 'Bell Tower', parentId: city.id });
    w.codex.createEntry({ type: 'lore', name: 'Legend of the bells', parentId: city.id });
    const d = w.settlements.detail(city.id);
    expect(d.districts.map((e) => e.name)).toEqual(['The Drowned Quarter']);
    expect(d.establishments.map((e) => e.name).sort()).toEqual(['Bell Tower', 'The Gilded Gull']);
  });

  it('refuses entries that are not settlements', () => {
    const w = tempWorld('fantasy');
    const person = w.codex.createEntry({ type: 'character', name: 'Ysolde' });
    expect(() => w.settlements.detail(person.id)).toThrow(NotFoundError);
  });
});
