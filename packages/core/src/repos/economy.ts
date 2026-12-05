import type { Db } from '../db/database.js';
import { newId } from '../db/database.js';
import {
  CURRENCY,
  ECONOMY_TEMPLATES,
  TRADE_GOOD,
  TRADE_ROUTE,
  economySettingsSchema,
  economyStarter,
  type EconomySettings,
} from '../shared/economy.js';
import type { Entry, Genre } from '../shared/types.js';
import type { CodexRepo } from './codex.js';

const SETTINGS_KEY = 'economy';

/** The Economy tool's data: built on codex entries plus one settings record. */
export class EconomyRepo {
  constructor(
    private db: Db,
    private codex: CodexRepo,
  ) {}

  /**
   * On first use: add the entry types, a starting currency for the genre, and a cost-of-living
   * table priced in it. Later calls only fill in anything that went missing.
   */
  ensureSetup(genre: Genre) {
    this.db.tx(() => {
      const types = new Set(this.codex.templates().map((t) => t.type));
      for (const t of ECONOMY_TEMPLATES) if (!types.has(t.type)) this.codex.createTemplate(t);
      if (this.db.get('SELECT 1 FROM world_data WHERE key = ?', [SETTINGS_KEY])) return;

      const starter = economyStarter(genre);
      const currency =
        this.currencies()[0] ??
        this.codex.createEntry({
          type: CURRENCY,
          name: starter.currency.name,
          fields: {
            symbol: starter.currency.symbol,
            denominations: starter.currency.denominations,
            rate: 1,
          },
        });
      this.saveSettings({
        referenceCurrencyId: currency.id,
        costOfLiving: starter.costOfLiving.map((c) => ({
          id: newId(),
          item: c.item,
          category: c.category,
          price: { amount: c.amount, currencyId: currency.id, denom: c.denom },
        })),
      });
    });
  }

  settings(): EconomySettings {
    const row = this.db.get<{ value: string }>('SELECT value FROM world_data WHERE key = ?', [
      SETTINGS_KEY,
    ]);
    const parsed = economySettingsSchema.safeParse(row ? JSON.parse(row.value) : {});
    return parsed.success ? parsed.data : economySettingsSchema.parse({});
  }

  saveSettings(settings: EconomySettings): EconomySettings {
    const clean = economySettingsSchema.parse(settings);
    this.db.run(
      'INSERT INTO world_data (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
      [SETTINGS_KEY, JSON.stringify(clean)],
    );
    return clean;
  }

  currencies(): Entry[] {
    return this.codex.entries({ type: CURRENCY });
  }

  goods(): Entry[] {
    return this.codex.entries({ type: TRADE_GOOD });
  }

  routes(): Entry[] {
    return this.codex.entries({ type: TRADE_ROUTE });
  }
}
