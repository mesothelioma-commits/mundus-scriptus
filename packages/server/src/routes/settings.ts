import { PRESET_THEMES, updateAppearanceInput, type AppSettings } from '@wb/core';
import type { App } from '../app.js';

export function settingsRoutes(app: App) {
  const { settings } = app.state;
  const remote = app.access === 'remote';

  /**
   * Settings as pages see them: never the network setup (the password hash and signed-in
   * devices have their own local-only calls), and no folder paths for other devices.
   */
  const visible = (s: AppSettings) => ({
    appearance: s.appearance,
    recentWorlds: remote ? [] : s.recentWorlds,
    lastWorldPath: remote ? null : s.lastWorldPath,
  });

  app.get('/api/settings', async () => ({
    settings: visible(settings.get()),
    presets: PRESET_THEMES,
  }));

  app.patch('/api/settings/appearance', async (req) => {
    const patch = updateAppearanceInput.parse(req.body);
    const changes = Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined));
    const next = settings.update((s) => {
      s.appearance = { ...s.appearance, ...changes };
      // Custom themes can never claim to be built in or reuse a preset id.
      s.appearance.customThemes = s.appearance.customThemes
        .filter((t) => !PRESET_THEMES.some((p) => p.id === t.id))
        .map((t) => ({ ...t, builtIn: false }));
    });
    return { settings: visible(next), presets: PRESET_THEMES };
  });
}
