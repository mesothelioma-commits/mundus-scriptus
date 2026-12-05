import { techSettingsSchema } from '@wb/core';
import type { App } from '../app.js';

export function technologyRoutes(app: App) {
  const tech = () => app.state.world.technology;
  const genre = () => app.state.world.world.genre;

  app.get('/api/technology', async () => {
    tech().ensureSetup(genre());
    return { settings: tech().settings(), technologies: tech().technologies() };
  });

  app.put('/api/technology/settings', async (req) =>
    tech().saveSettings(techSettingsSchema.parse(req.body)),
  );

  app.post('/api/technology/starter', async () => {
    const added = tech().addStarter(genre());
    app.state.world.indexMentions();
    return { added };
  });
}
