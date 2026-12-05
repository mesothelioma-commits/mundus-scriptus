import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { appSettingsSchema, type AppSettings } from '../shared/settings.js';
import type { Genre, WorldSummary } from '../shared/types.js';

const MAX_RECENT = 12;

/**
 * App-wide settings in a JSON file (themes, recent worlds). Invalid or corrupt files never
 * stop the app: bad values fall back to defaults and a corrupt file is kept as `.corrupt`.
 */
export class SettingsStore {
  private data: AppSettings;
  private readonly file: string;

  constructor(dataDir: string) {
    mkdirSync(dataDir, { recursive: true });
    this.file = join(dataDir, 'settings.json');
    this.data = this.load();
  }

  get(): AppSettings {
    return structuredClone(this.data);
  }

  update(fn: (draft: AppSettings) => void): AppSettings {
    const draft = structuredClone(this.data);
    fn(draft);
    this.data = appSettingsSchema.parse(draft);
    this.save();
    return this.get();
  }

  rememberWorld(path: string, name: string, genre: Genre) {
    this.update((s) => {
      const entry: WorldSummary = { name, path, genre, lastOpened: new Date().toISOString() };
      s.recentWorlds = [entry, ...s.recentWorlds.filter((w) => w.path !== path)].slice(
        0,
        MAX_RECENT,
      );
      s.lastWorldPath = path;
    });
  }

  forgetWorld(path: string) {
    this.update((s) => {
      s.recentWorlds = s.recentWorlds.filter((w) => w.path !== path);
      if (s.lastWorldPath === path) s.lastWorldPath = null;
    });
  }

  private load(): AppSettings {
    if (!existsSync(this.file)) return appSettingsSchema.parse({});
    try {
      const parsed = appSettingsSchema.safeParse(JSON.parse(readFileSync(this.file, 'utf8')));
      if (parsed.success) return parsed.data;
    } catch {
      // fall through
    }
    copyFileSync(this.file, join(dirname(this.file), `${basename(this.file)}.corrupt`));
    return appSettingsSchema.parse({});
  }

  /** Write to a temp file then rename, so a crash never leaves a half-written file. */
  private save() {
    const tmp = `${this.file}.tmp`;
    writeFileSync(tmp, JSON.stringify(this.data, null, 2));
    renameSync(tmp, this.file);
  }
}
