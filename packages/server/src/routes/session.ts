import { setHostPasswordInput, updateHostInput, type SessionInfo } from '@wb/core';
import { z } from 'zod';
import type { App } from '../app.js';
import { idParam } from '../app.js';
import {
  clearedSessionCookie,
  hashPassword,
  LoginThrottle,
  readCookie,
  SESSION_COOKIE,
  sessionCookie,
  verifyPassword,
} from '../host/auth.js';
import { deviceLabel } from '../host/network.js';

const loginInput = z.object({ password: z.string().min(1, 'Enter the password').max(200) });
const changesQuery = z.object({
  since: z.coerce.number().int().min(0).default(0),
  client: z.string().max(100).default(''),
});

/** Signing in and out (other devices), and "has anything changed?" (every page). */
export function sessionRoutes(app: App) {
  const { state } = app;
  const remote = app.access === 'remote';
  const throttle = new LoginThrottle();
  /** Behind a reverse proxy that speaks HTTPS, the cookie must be Secure too. */
  const secure = (proto: unknown) => app.secure || proto === 'https';

  app.get('/api/session', async (req): Promise<SessionInfo> => {
    if (!remote) return { remote: false, signedIn: true };
    const signedIn = !!state.sessions.verify(readCookie(req.headers.cookie, SESSION_COOKIE));
    return { remote: true, signedIn, canSignIn: !!state.settings.get().host.passwordHash };
  });

  if (remote) {
    app.post('/api/session/login', async (req, reply) => {
      const wait = throttle.wait(req.ip);
      if (wait > 0) {
        return reply.code(429).send({
          error: 'too_many',
          message: `Too many wrong passwords. Try again in ${Math.ceil(wait / 1000)} seconds.`,
        });
      }
      const { password } = loginInput.parse(req.body);
      if (!(await verifyPassword(password, state.settings.get().host.passwordHash))) {
        throttle.fail(req.ip);
        return reply.code(401).send({ error: 'wrong_password', message: 'Wrong password' });
      }
      throttle.succeed(req.ip);
      const token = state.sessions.create(deviceLabel(req.headers['user-agent']));
      reply.header('set-cookie', sessionCookie(token, secure(req.headers['x-forwarded-proto'])));
      return { remote: true, signedIn: true, canSignIn: true } satisfies SessionInfo;
    });

    app.post('/api/session/logout', async (req, reply) => {
      const token = readCookie(req.headers.cookie, SESSION_COOKIE);
      if (token) state.sessions.revokeToken(token);
      reply.header('set-cookie', clearedSessionCookie(secure(req.headers['x-forwarded-proto'])));
      return { remote: true, signedIn: false, canSignIn: true } satisfies SessionInfo;
    });
  }

  app.get('/api/changes', async (req) => {
    const { since, client } = changesQuery.parse(req.query);
    return {
      revision: state.changes.current,
      foreign: state.changes.foreignSince(since, client),
      worldId: state.worldOrNull?.world.id ?? null,
      // Pages only need to keep asking while other devices can make changes.
      shared: remote || !!state.host?.running,
    };
  });
}

/** Network hosting settings: only for the app's own window, never for other devices. */
export function hostRoutes(app: App) {
  const { state } = app;
  const host = () => {
    if (!state.host)
      throw Object.assign(new Error('This server cannot share'), { statusCode: 400 });
    return state.host;
  };

  app.get('/api/host', async () => host().status());

  app.patch('/api/host', async (req) => {
    const patch = updateHostInput.parse(req.body);
    const changes = Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined));
    state.settings.update((s) => {
      s.host = { ...s.host, ...changes };
    });
    await host().apply();
    return host().status();
  });

  app.put('/api/host/password', async (req) => {
    const { password } = setHostPasswordInput.parse(req.body);
    const passwordHash = await hashPassword(password);
    state.settings.update((s) => {
      s.host.passwordHash = passwordHash;
    });
    // A new password signs every device out.
    state.sessions.revokeAll();
    await host().apply();
    return host().status();
  });

  app.delete('/api/host/sessions/:id', async (req) => {
    state.sessions.revoke(idParam(req));
    return host().status();
  });

  app.delete('/api/host/sessions', async () => {
    state.sessions.revokeAll();
    return host().status();
  });
}
