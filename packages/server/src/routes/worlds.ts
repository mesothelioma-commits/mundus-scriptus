import { createHash } from 'node:crypto';
import {
  createWorldInput,
  GENRES,
  NotFoundError,
  openWorldInput,
  type CurrentWorld,
  type WorldSummary,
} from '@wb/core';
import { z } from 'zod';
import type { App } from '../app.js';

/**
 * Browsers on other devices never see or choose paths on this computer. Where the app's own
 * window gets a world's folder, they get an opaque id for it, which only names a world in
 * the recent list.
 */
const REMOTE_PREFIX = 'world:';
const remoteId = (path: string) =>
  REMOTE_PREFIX + createHash('sha256').update(path).digest('hex').slice(0, 24);

export function worldRoutes(app: App) {
  const { state } = app;
  const remote = app.access === 'remote';

  const current = (): CurrentWorld | null => {
    const w = state.worldOrNull;
    return w ? { world: w.world, path: remote ? remoteId(w.dir) : w.dir } : null;
  };

  const recent = (): WorldSummary[] =>
    state.settings.get().recentWorlds.map((w) => (remote ? { ...w, path: remoteId(w.path) } : w));

  /** The real folder for what the page sent: a path (own window) or an id (other devices). */
  const folderFor = (given: string): string => {
    if (!remote) return given;
    const found = state.settings.get().recentWorlds.find((w) => remoteId(w.path) === given);
    if (!found) throw new NotFoundError('That world is not in the recent list');
    return found.path;
  };

  app.get('/api/worlds/current', async () => ({ current: current() }));

  app.get('/api/worlds/recent', async () => ({
    recent: recent(),
    worldsDir: remote ? '' : state.worldsDir,
    genres: GENRES,
  }));

  app.post('/api/worlds', async (req) => {
    const input = createWorldInput.parse(req.body);
    // Other devices always create worlds in the app's worlds folder.
    state.create(remote ? { ...input, parentDir: undefined } : input);
    return { current: current() };
  });

  app.post('/api/worlds/open', async (req) => {
    state.open(folderFor(openWorldInput.parse(req.body).path));
    return { current: current() };
  });

  app.post('/api/worlds/close', async () => {
    state.close();
    return { current: null };
  });

  app.post('/api/worlds/forget', async (req) => {
    state.settings.forgetWorld(folderFor(openWorldInput.parse(req.body).path));
    return { recent: recent() };
  });

  app.patch('/api/worlds/current', async (req) => {
    const { name } = z.object({ name: z.string().trim().min(1).max(200) }).parse(req.body);
    const world = state.world.rename(name);
    state.settings.rememberWorld(state.world.dir, world.name, world.genre);
    return { current: current() };
  });
}
