import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { tempDir } from '../test/helpers.js';
import { SettingsStore } from './settingsStore.js';

describe('settings store', () => {
  it('starts with defaults and persists changes', () => {
    const dir = tempDir();
    const s = new SettingsStore(dir);
    expect(s.get().appearance.mode).toBe('system');
    s.update((d) => {
      d.appearance.mode = 'dark';
    });
    expect(new SettingsStore(dir).get().appearance.mode).toBe('dark');
  });

  it('keeps a most-recent-first list of worlds without duplicates', () => {
    const s = new SettingsStore(tempDir());
    s.rememberWorld('/a', 'A', 'fantasy');
    s.rememberWorld('/b', 'B', 'scifi');
    s.rememberWorld('/a', 'A', 'fantasy');
    expect(s.get().recentWorlds.map((w) => w.path)).toEqual(['/a', '/b']);
    expect(s.get().lastWorldPath).toBe('/a');
    s.forgetWorld('/a');
    expect(s.get().lastWorldPath).toBeNull();
  });

  it('survives a corrupt file and keeps a copy of it', () => {
    const dir = tempDir();
    writeFileSync(join(dir, 'settings.json'), '{ not json');
    const s = new SettingsStore(dir);
    expect(s.get().recentWorlds).toEqual([]);
    expect(readFileSync(join(dir, 'settings.json.corrupt'), 'utf8')).toBe('{ not json');
  });

  it('drops invalid theme values instead of failing', () => {
    const dir = tempDir();
    writeFileSync(
      join(dir, 'settings.json'),
      JSON.stringify({
        appearance: {
          customThemes: [
            {
              id: 'mine',
              name: 'Mine',
              mode: 'dark',
              tokens: { bg: '#000000', ink: 'red; x', nope: '1' },
            },
          ],
        },
      }),
    );
    const theme = new SettingsStore(dir).get().appearance.customThemes[0]!;
    expect(theme.tokens).toEqual({ bg: '#000000' });
    expect(existsSync(join(dir, 'settings.json.corrupt'))).toBe(false);
  });
});
