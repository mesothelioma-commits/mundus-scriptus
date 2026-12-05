import { describe, expect, it } from 'vitest';
import { tempWorld } from '../test/helpers.js';
import { TECHNOLOGY, techData } from '../shared/technology.js';

describe('technology', () => {
  it('adds the type and genre eras on first use', () => {
    const w = tempWorld('fantasy');
    w.technology.ensureSetup('fantasy');
    expect(w.codex.getTemplate(TECHNOLOGY).fields.map((f) => f.key)).toContain('heldBy');
    expect(w.technology.settings().eras.map((e) => e.name)[0]).toBe('Stone Age');
  });

  it('extends the science-fiction technology type without losing its own fields', () => {
    const w = tempWorld('scifi');
    const before = w.codex.getTemplate(TECHNOLOGY).fields.map((f) => f.key);
    w.technology.ensureSetup('scifi');
    w.technology.ensureSetup('scifi');
    const after = w.codex.getTemplate(TECHNOLOGY).fields.map((f) => f.key);
    for (const k of before) expect(after).toContain(k);
    expect(after.filter((k) => k === 'impact')).toHaveLength(1);
    expect(after).toContain('heldBy');
  });

  it('adds a starter tree with prerequisites and eras, once', () => {
    const w = tempWorld('fantasy');
    expect(w.technology.addStarter('fantasy')).toBeGreaterThan(5);
    expect(w.technology.addStarter('fantasy')).toBe(0);
    const techs = w.technology.technologies();
    const steel = techs.find((t) => t.name === 'Steel')!;
    const iron = techs.find((t) => t.name === 'Iron working')!;
    expect(techData(steel).prerequisites).toEqual([iron.id]);
    expect(techData(steel).eraId).toBe(w.technology.settings().eras[4]!.id);
  });
});
