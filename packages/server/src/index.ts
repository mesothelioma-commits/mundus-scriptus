import type { App } from './app.js';
import { buildApp } from './build.js';
import { HostController } from './host/controller.js';
import { AppState } from './state.js';

export type { App } from './app.js';
export { AppState } from './state.js';
export { HostController } from './host/controller.js';

export interface ServerOptions {
  /** Every /api request must send `Authorization: Bearer <token>`. */
  token: string;
  /** Where app settings live (the desktop app's user data folder). */
  dataDir: string;
  /** Default folder for new worlds. */
  worldsDir: string;
  /** Folder with the built UI to serve at `/`. Omit when the UI runs from the Vite dev server. */
  uiDir?: string;
  /** Built UI for browsers on other devices; defaults to `uiDir`. */
  remoteUiDir?: string;
  /** Extra browser origins allowed to call the API (the Vite dev server in development). */
  devOrigins?: string[];
  /** Reopen the world from the previous session. */
  reopenLastWorld?: boolean;
  /** Share on the network again if it was shared when the app last closed. */
  restoreHosting?: boolean;
  logger?: boolean;
}

/**
 * The app's own server, for its window on this computer. It listens wherever the caller
 * says (the desktop app: 127.0.0.1 only). Network hosting, when turned on, is a second
 * server sharing the same state (`app.state.host`).
 */
export async function createServer(opts: ServerOptions): Promise<App> {
  const state = new AppState(opts.dataDir, opts.worldsDir);
  if (opts.reopenLastWorld) state.reopenLast();
  const host = new HostController(state, {
    uiDir: opts.remoteUiDir ?? opts.uiDir,
    logger: opts.logger,
  });
  state.host = host;

  const app = await buildApp({
    access: 'local',
    state,
    token: opts.token,
    uiDir: opts.uiDir,
    devOrigins: opts.devOrigins,
    logger: opts.logger,
  });
  app.addHook('onClose', async () => {
    await host.stop();
    state.shutdown();
  });
  // A failure is kept in the host status for the Network settings to show.
  if (opts.restoreHosting) await host.apply();
  return app;
}
