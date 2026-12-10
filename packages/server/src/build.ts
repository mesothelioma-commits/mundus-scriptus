import { timingSafeEqual } from 'node:crypto';
import Fastify from 'fastify';
import cors from '@fastify/cors';
import fastifyStatic from '@fastify/static';
import { APP_NAME, type NetworkMode } from '@wb/core';
import { errorHandler, type Access, type App } from './app.js';
import { readCookie, SESSION_COOKIE } from './host/auth.js';
import { isLoopbackAddress, isPrivateAddress } from './host/network.js';
import type { TlsFiles } from './host/tls.js';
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
import { hostRoutes, sessionRoutes } from './routes/session.js';
import type { AppState } from './state.js';

/** No page of the app may load from or talk to anywhere but its own server. */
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

export const WORLD_HEADER = 'x-wb-world';
export const CLIENT_HEADER = 'x-wb-client';

/** Calls that don't depend on which world is open, so the world guard leaves them alone. */
const WORLD_FREE = /^\/api\/(worlds|session|host|settings|changes|health)(\/|$)/;
/** Calls that don't change the world's data. */
const NOT_A_CHANGE = /^\/api\/(session|host)(\/|$)/;
/** Calls a browser that hasn't signed in may make. */
const SIGNED_OUT_OK = /^\/api\/session(\/login|\/logout)?$/;

function tokensMatch(given: string, expected: string): boolean {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

const pathOf = (url: string) => url.split('?', 1)[0]!;

/** `host:port` of an Origin header, or null if there is none or it is malformed. */
function originHost(origin: string | undefined): string | null {
  if (!origin) return null;
  try {
    return new URL(origin).host;
  } catch {
    return null;
  }
}

export interface BuildOptions {
  access: Access;
  state: AppState;
  /** Local only: every /api request must send `Authorization: Bearer <token>`. */
  token?: string;
  /** Folder with the built UI to serve at `/`. */
  uiDir?: string;
  /** Local only: browser origins allowed to call the API (the Vite dev server). */
  devOrigins?: string[];
  logger?: boolean;
  /** Remote only. */
  mode?: NetworkMode;
  https?: TlsFiles;
  behindProxy?: boolean;
}

export async function buildApp(opts: BuildOptions): Promise<App> {
  const remote = opts.access === 'remote';
  const fastify = Fastify({
    logger: opts.logger ?? false,
    bodyLimit: 50 * 1024 * 1024,
    ...(opts.https ? { https: opts.https } : {}),
    // Behind a reverse proxy, the browser's own address comes in X-Forwarded-For.
    ...(remote && opts.behindProxy ? { trustProxy: ['127.0.0.1', '::1'] } : {}),
    // Turning hosting off must cut off other devices at once, not when they go quiet.
    ...(remote ? { forceCloseConnections: true } : {}),
  });
  fastify.decorate('state', opts.state);
  fastify.decorate('access', opts.access);
  fastify.decorate('secure', !!opts.https);
  const app = fastify as unknown as App;
  const { state } = opts;

  app.setErrorHandler(errorHandler);

  if (!remote && opts.devOrigins?.length) {
    await app.register(cors, {
      origin: opts.devOrigins,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
      allowedHeaders: ['content-type', 'authorization', WORLD_HEADER, CLIENT_HEADER],
    });
  }

  if (remote) {
    app.addHook('onRequest', async (req, reply) => {
      // Who may connect at all, by address (checked for every request, pages included).
      const from = req.socket.remoteAddress;
      const allowed =
        opts.mode === 'lan'
          ? isPrivateAddress(from)
          : opts.behindProxy
            ? isLoopbackAddress(from)
            : true;
      if (!allowed) {
        return reply
          .code(403)
          .type('text/plain')
          .send('Mundus Scriptus is only shared with devices on its own network.');
      }

      const path = pathOf(req.url);
      if (!path.startsWith('/api/')) return;

      // A page from another site must not be able to make changes with this browser's cookie.
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        const host = (opts.behindProxy && req.headers['x-forwarded-host']) || req.headers.host;
        if (!originHost(req.headers.origin) || originHost(req.headers.origin) !== host)
          return reply
            .code(403)
            .send({ error: 'forbidden', message: 'Cross-site request refused' });
      }

      if (SIGNED_OUT_OK.test(path)) return;
      const session = state.sessions.verify(readCookie(req.headers.cookie, SESSION_COOKIE));
      if (!session)
        return reply.code(401).send({ error: 'unauthorized', message: 'Sign in to continue' });
    });
  } else {
    app.addHook('onRequest', async (req, reply) => {
      if (!req.url.startsWith('/api/') || req.method === 'OPTIONS') return;
      const header = req.headers.authorization ?? '';
      let given = header.startsWith('Bearer ') ? header.slice(7) : '';
      // Images (<img src>) can't send headers; asset GETs may carry the token as ?t=.
      if (!given && req.method === 'GET' && req.url.startsWith('/api/assets/')) {
        given = new URL(req.url, 'http://local').searchParams.get('t') ?? '';
      }
      if (!opts.token || !tokensMatch(given, opts.token)) {
        return reply
          .code(401)
          .send({ error: 'unauthorized', message: 'Missing or wrong session token' });
      }
    });
  }

  // Several devices share one open world. A page still showing the world that was open before
  // another device switched it must not write into the new one.
  app.addHook('preHandler', async (req, reply) => {
    const expected = req.headers[WORLD_HEADER];
    if (typeof expected !== 'string' || !expected) return;
    const path = pathOf(req.url);
    if (!path.startsWith('/api/') || WORLD_FREE.test(path)) return;
    if (state.worldOrNull?.world.id !== expected) {
      return reply.code(409).send({
        error: 'world_changed',
        message: 'Another device opened a different world',
      });
    }
  });

  app.addHook('onResponse', async (req, reply) => {
    if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return;
    if (reply.statusCode >= 400) return;
    const path = pathOf(req.url);
    if (!path.startsWith('/api/') || NOT_A_CHANGE.test(path)) return;
    const client = req.headers[CLIENT_HEADER];
    state.changes.bump(typeof client === 'string' ? client : '');
  });

  app.get('/api/health', async () => ({ ok: true, app: APP_NAME }));
  sessionRoutes(app);
  if (!remote) hostRoutes(app);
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
  await app.register(fastifyStatic, {
    root: opts.uiDir ?? state.dataDir,
    serve: !!opts.uiDir,
  });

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
  } else if (remote) {
    app.setNotFoundHandler((req, reply) => {
      if (req.url.startsWith('/api/'))
        return reply.code(404).send({ error: 'not_found', message: 'No such endpoint' });
      return reply
        .code(503)
        .type('text/plain')
        .send('This build of Mundus Scriptus has no pages to share. Run `pnpm build` first.');
    });
  }

  return app;
}
