import { economySettingsSchema } from '@wb/core';
import type { App } from '../app.js';

export function economyRoutes(app: App) {
  const eco = () => app.state.world.economy;

  /** Everything the Economy tool shows, set up on first use. */
  app.get('/api/economy', async () => {
    eco().ensureSetup(app.state.world.world.genre);
    return {
      settings: eco().settings(),
      currencies: eco().currencies(),
      goods: eco().goods(),
      routes: eco().routes(),
    };
  });

  app.put('/api/economy/settings', async (req) =>
    eco().saveSettings(economySettingsSchema.parse(req.body)),
  );
}
