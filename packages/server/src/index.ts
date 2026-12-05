import { timingSafeEqual } from 'node:crypto';
import Fastify from 'fastify';
import cors from '@fastify/cors';
import fastifyStatic from '@fastify/static';
import { APP_NAME } from '@wb/core';
import { errorHandler, type App } from './app.js';
import { assetRoutes } from './routes/assets.js';
import { codexRoutes } from './routes/codex.js';
import { goalRoutes } from './routes/goals.js';
import { magicRoutes } from './routes/magic.js';
import { mapRoutes } from './routes/maps.js';
import { exportRoutes } from './routes/exports.js';
import { timelineRoutes } from './routes/timeline.js';
import { economyRoutes } from './routes/economy.js';
import { governmentRoutes } from './routes/governments.js';
import { settlementRoutes } from './routes/settlements.js';
import { technologyRoutes } from './routes/technology.js';
import { manuscriptRoutes } from './routes/manuscript.js';
import { settingsRoutes } from './routes/settings.js';
import { worldRoutes } from './routes/worlds.js';
import { commentRoutes } from './routes/comments.js';
import { brainstormRoutes } from './routes/brainstorm.js';
import { draftRoutes } from './routes/drafts.js';
import { factionRoutes } from './routes/factions.js';
import { familyRoutes } from './routes/family.js';
import { AppState } from './state.js';

export type { App } from './app.js';
export { AppState } from './state.js';

export interface ServerOptions {
  /** Every /api request must send `Authorization: Bearer <token>`. */
  token: string;
  /** Where app settings live (the desktop app's user data folder). */
  dataDir: string;
  /** Default folder for new worlds. */
  worldsDir: string;
  /** Folder with the built UI to serve at `/`. Omit when the UI runs from the Vite dev server. */
  uiDir?: string;
  /** Extra browser origins allowed to call the API (the Vite dev server in development). */
  devOrigins?: string[];
  /** Reopen the world from the previous session. */
  reopenLastWorld?: boolean;
  logger?: boolean;
}

/** Fully local app: nothing may load from or talk to the network. */
const UI_CSP = [
  "default-src 'self'",
  "img-src 'self' data: blob:",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self' data:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "frame-ancestors 'none'",
].join('; ');

function tokensMatch(given: string, expected: string): boolean {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function createServer(opts: ServerOptions): Promise<App> {
  const fastify = Fastify({ logger: opts.logger ?? false, bodyLimit: 50 * 1024 * 1024 });
  const state = new AppState(opts.dataDir, opts.worldsDir);
  if (opts.reopenLastWorld) state.reopenLast();
  fastify.decorate('state', state);
  const app = fastify as unknown as App;

  app.setErrorHandler(errorHandler);
  app.addHook('onClose', async () => state.shutdown());

  if (opts.devOrigins?.length) {
    await app.register(cors, {
      origin: opts.devOrigins,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    });
  }

  app.addHook('onRequest', async (req, reply) => {
    if (!req.url.startsWith('/api/') || req.method === 'OPTIONS') return;
    const header = req.headers.authorization ?? '';
    let given = header.startsWith('Bearer ') ? header.slice(7) : '';
    // Images (<img src>) can't send headers; asset GETs may carry the token as ?t=.
    if (!given && req.method === 'GET' && req.url.startsWith('/api/assets/')) {
      given = new URL(req.url, 'http://local').searchParams.get('t') ?? '';
    }
    if (!tokensMatch(given, opts.token)) {
      return reply
        .code(401)
        .send({ error: 'unauthorized', message: 'Missing or wrong session token' });
    }
  });

  app.get('/api/health', async () => ({ ok: true, app: APP_NAME }));
  worldRoutes(app);
  manuscriptRoutes(app);
  codexRoutes(app);
  settingsRoutes(app);
  assetRoutes(app);
  goalRoutes(app);
  magicRoutes(app);
  mapRoutes(app);
  exportRoutes(app);
  timelineRoutes(app);
  economyRoutes(app);
  governmentRoutes(app);
  settlementRoutes(app);
  technologyRoutes(app);
  commentRoutes(app);
  brainstormRoutes(app);
  draftRoutes(app);
  factionRoutes(app);
  familyRoutes(app);

  // sendFile is used for assets even when the UI comes from the dev server.
  await app.register(fastifyStatic, { root: opts.uiDir ?? opts.dataDir, serve: !!opts.uiDir });

  if (opts.uiDir) {
    app.addHook('onSend', async (req, reply) => {
      if (!req.url.startsWith('/api/')) reply.header('content-security-policy', UI_CSP);
    });
    // Client-side routing: unknown non-API paths get the app shell.
    app.setNotFoundHandler((req, reply) => {
      if (req.url.startsWith('/api/'))
        return reply.code(404).send({ error: 'not_found', message: 'No such endpoint' });
      return reply.sendFile('index.html');
    });
  }

  return app;
}
