import { describe, expect, it } from 'vitest';
import { tempDir, tempWorld } from '../test/helpers.js';
import { CURRENCY, formatPrice } from '../shared/economy.js';
import { exportWorld, importWorld } from '../export/worldArchive.js';

describe('economy', () => {
  it('starts a fantasy world with crowns and a priced cost-of-living table, once', () => {
    const w = tempWorld('fantasy');
    w.economy.ensureSetup('fantasy');
    w.economy.ensureSetup('fantasy');
    const currencies = w.economy.currencies();
    expect(currencies.map((c) => c.name)).toEqual(['Crown']);
    const s = w.economy.settings();
    expect(s.referenceCurrencyId).toBe(currencies[0]!.id);
    const inn = s.costOfLiving.find((c) => c.item === 'Night at an inn')!;
    expect(formatPrice(inn.price!, currencies)).toBe('1 shilling');
  });

  it('starts other genres with their own money', () => {
    const w = tempWorld('scifi');
    w.economy.ensureSetup('scifi');
    expect(w.economy.currencies().map((c) => c.name)).toEqual(['Credit']);
  });

  it('keeps settings valid and survives a world archive', async () => {
    const w = tempWorld('modern');
    w.economy.ensureSetup('modern');
    w.economy.saveSettings({ ...w.economy.settings(), costOfLiving: [] });
    expect(w.economy.settings().costOfLiving).toEqual([]);
    w.codex.createEntry({ type: CURRENCY, name: 'Euro', fields: { rate: 1.1 } });
    const copy = await importWorld(tempDir(), await exportWorld(w));
    expect(copy.economy.settings()).toEqual(w.economy.settings());
    expect(copy.economy.currencies().map((c) => c.name)).toEqual(['Dollar', 'Euro']);
    copy.close();
  });
});
