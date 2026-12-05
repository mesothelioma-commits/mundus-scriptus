import { createWorldInput, GENRES, openWorldInput, type CurrentWorld } from '@wb/core';
import { z } from 'zod';
import type { App } from '../app.js';

export function worldRoutes(app: App) {
  const { state } = app;

  const current = (): CurrentWorld | null => {
    const w = state.worldOrNull;
    return w ? { world: w.world, path: w.dir } : null;
  };

  app.get('/api/worlds/current', async () => ({ current: current() }));

  app.get('/api/worlds/recent', async () => ({
    recent: state.settings.get().recentWorlds,
    worldsDir: state.worldsDir,
    genres: GENRES,
  }));

  app.post('/api/worlds', async (req) => {
    state.create(createWorldInput.parse(req.body));
    return { current: current() };
  });

  app.post('/api/worlds/open', async (req) => {
    state.open(openWorldInput.parse(req.body).path);
    return { current: current() };
  });

  app.post('/api/worlds/close', async () => {
    state.close();
    return { current: null };
  });

  app.post('/api/worlds/forget', async (req) => {
    state.settings.forgetWorld(openWorldInput.parse(req.body).path);
    return { recent: state.settings.get().recentWorlds };
  });

  app.patch('/api/worlds/current', async (req) => {
    const { name } = z.object({ name: z.string().trim().min(1).max(200) }).parse(req.body);
    const world = state.world.rename(name);
    state.settings.rememberWorld(state.world.dir, world.name, world.genre);
    return { current: current() };
  });
}
