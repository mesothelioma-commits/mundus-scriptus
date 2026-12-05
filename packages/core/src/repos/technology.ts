import type { Db } from '../db/database.js';
import {
  TECHNOLOGY,
  TECH_FIELDS,
  TECH_TEMPLATE,
  defaultEras,
  techSettingsSchema,
  techStarter,
  type TechSettings,
} from '../shared/technology.js';
import type { Entry, Genre } from '../shared/types.js';
import type { CodexRepo } from './codex.js';

const SETTINGS_KEY = 'technology';

/** The Technology tool: technology entries plus the world's list of eras. */
export class TechnologyRepo {
  constructor(
    private db: Db,
    private codex: CodexRepo,
  ) {}

  /**
   * Make sure the technology type has the tool's fields (adding only missing ones, so a
   * world's own changes to the type are kept) and that the world has a list of eras.
   */
  ensureSetup(genre: Genre) {
    this.db.tx(() => {
      const existing = this.codex.templates().find((t) => t.type === TECHNOLOGY);
      if (!existing) {
        this.codex.createTemplate(TECH_TEMPLATE);
      } else {
        const keys = new Set(existing.fields.map((f) => f.key));
        const missing = TECH_FIELDS.filter((f) => !keys.has(f.key));
        if (missing.length)
          this.codex.updateTemplate(TECHNOLOGY, {
            ...existing,
            fields: [...existing.fields, ...missing],
          });
      }
      if (!this.db.get('SELECT 1 FROM world_data WHERE key = ?', [SETTINGS_KEY])) {
        this.saveSettings({ eras: defaultEras(genre) });
      }
    });
  }

  settings(): TechSettings {
    const row = this.db.get<{ value: string }>('SELECT value FROM world_data WHERE key = ?', [
      SETTINGS_KEY,
    ]);
    const parsed = techSettingsSchema.safeParse(row ? JSON.parse(row.value) : {});
    return parsed.success ? parsed.data : techSettingsSchema.parse({});
  }

  saveSettings(settings: TechSettings): TechSettings {
    const clean = techSettingsSchema.parse(settings);
    this.db.run(
      'INSERT INTO world_data (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
      [SETTINGS_KEY, JSON.stringify(clean)],
    );
    return clean;
  }

  technologies(): Entry[] {
    return this.codex.entries({ type: TECHNOLOGY });
  }

  /** Add the genre's example tree, skipping technologies whose names already exist. */
  addStarter(genre: Genre): number {
    return this.db.tx(() => {
      this.ensureSetup(genre);
      const eras = this.settings().eras;
      const byName = new Map(this.technologies().map((t) => [t.name.toLowerCase(), t.id]));
      let added = 0;
      for (const [name, category, era, prereqs] of techStarter(genre)) {
        if (byName.has(name.toLowerCase())) continue;
        const created = this.codex.createEntry({
          type: TECHNOLOGY,
          name,
          fields: {
            category,
            status: 'Common',
            era: eras[era]?.id ?? null,
            prerequisites: prereqs
              .map((p) => byName.get(p.toLowerCase()))
              .filter((id): id is string => !!id),
          },
        });
        byName.set(name.toLowerCase(), created.id);
        added++;
      }
      return added;
    });
  }
}
