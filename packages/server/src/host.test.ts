import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { App } from './app.js';
import { buildApp } from './build.js';
import { hashPassword } from './host/auth.js';
import { ChangeLog } from './host/changes.js';
import { deviceLabel, isPrivateAddress } from './host/network.js';
import { createServer } from './index.js';
import { SettingsStore } from '@wb/core';
import type { NetworkMode } from '@wb/core';

const apps: App[] = [];
const dirs: string[] = [];

afterEach(async () => {
  while (apps.length) await apps.pop()!.close();
  while (dirs.length) rmSync(dirs.pop()!, { recursive: true, force: true });
});

function tmp() {
  const d = mkdtempSync(join(tmpdir(), 'wb-host-'));
  dirs.push(d);
  return d;
}

const LOCAL = { authorization: 'Bearer secret' };
const ORIGIN = { origin: 'http://192.168.1.20:47822', host: '192.168.1.20:47822' };
const PHONE = '192.168.1.50';

/** The app's own server plus a remote one sharing its state, with a password set. */
async function setup(mode: NetworkMode = 'lan') {
  const local = await createServer({ token: 'secret', dataDir: tmp(), worldsDir: tmp() });
  apps.push(local);
  const passwordHash = await hashPassword('correct horse');
  local.state.settings.update((s) => {
    s.host.passwordHash = passwordHash;
    s.host.mode = mode;
  });
  const remote = await buildApp({ access: 'remote', state: local.state, mode });
  apps.push(remote);
  return { local, remote };
}

async function signIn(remote: App, password = 'correct horse', from = PHONE) {
  const res = await remote.inject({
    method: 'POST',
    url: '/api/session/login',
    headers: ORIGIN,
    remoteAddress: from,
    payload: { password },
  });
  const cookie = String(res.headers['set-cookie'] ?? '').split(';')[0]!;
  return { res, cookie };
}

function as(remote: App, cookie: string) {
  return async (method: 'GET' | 'POST' | 'PATCH' | 'DELETE', url: string, payload?: object) => {
    const res = await remote.inject({
      method,
      url,
      remoteAddress: PHONE,
      headers: { ...ORIGIN, cookie },
      payload,
    });
    return { status: res.statusCode, body: res.json() };
  };
}

describe('network helpers', () => {
  it('knows which addresses are on a private network', () => {
    for (const ip of [
      '192.168.0.4',
      '10.1.2.3',
      '172.20.0.1',
      '100.101.102.103',
      '::1',
      'fe80::1',
      '::ffff:192.168.1.9',
      '127.0.0.1',
    ])
      expect(isPrivateAddress(ip), ip).toBe(true);
    for (const ip of ['8.8.8.8', '172.32.0.1', '2001:4860::1', '::ffff:1.1.1.1', undefined])
      expect(isPrivateAddress(ip), String(ip)).toBe(false);
  });

  it('names devices from their browser', () => {
    expect(
      deviceLabel(
        'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36',
      ),
    ).toBe('Chrome on Android');
    expect(
      deviceLabel(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile Safari/604.1',
      ),
    ).toBe('Safari on iOS');
  });

  it('tells a page about changes other pages made, not its own', () => {
    const log = new ChangeLog();
    log.bump('desk');
    log.bump('desk');
    expect(log.foreignSince(0, 'desk')).toBe(false);
    log.bump('phone');
    expect(log.foreignSince(2, 'desk')).toBe(true);
    expect(log.foreignSince(3, 'desk')).toBe(false);
  });
});

describe('signing in from another device', () => {
  it('serves the app shell but no data until signed in', async () => {
    const { remote } = await setup();
    const res = await remote.inject({ url: '/api/worlds/recent', remoteAddress: PHONE });
    expect(res.statusCode).toBe(401);
    const session = await remote.inject({ url: '/api/session', remoteAddress: PHONE });
    expect(session.json()).toEqual({ remote: true, signedIn: false, canSignIn: true });
  });

  it('signs in with the password and keeps the session in a cookie', async () => {
    const { remote } = await setup();
    const { res, cookie } = await signIn(remote);
    expect(res.statusCode).toBe(200);
    expect(String(res.headers['set-cookie'])).toMatch(/HttpOnly; SameSite=Strict/);
    const call = as(remote, cookie);
    expect((await call('GET', '/api/session')).body.signedIn).toBe(true);
    expect((await call('GET', '/api/worlds/recent')).status).toBe(200);
  });

  it('refuses a wrong password and slows down guessing', async () => {
    const { remote } = await setup();
    for (let i = 0; i < 5; i++) expect((await signIn(remote, 'wrong')).res.statusCode).toBe(401);
    expect((await signIn(remote, 'wrong')).res.statusCode).toBe(401);
    // Now even the right password has to wait.
    expect((await signIn(remote)).res.statusCode).toBe(429);
    // Another device on the network is not held up.
    expect((await signIn(remote, 'correct horse', '192.168.1.51')).res.statusCode).toBe(200);
  });

  it('stores only a hash of the session, and signing out ends it', async () => {
    const { local, remote } = await setup();
    const { cookie } = await signIn(remote);
    const token = cookie.split('=')[1]!;
    const stored = local.state.settings.get().host.sessions;
    expect(stored).toHaveLength(1);
    expect(JSON.stringify(stored)).not.toContain(token);

    const call = as(remote, cookie);
    expect((await call('POST', '/api/session/logout')).status).toBe(200);
    expect((await call('GET', '/api/worlds/recent')).status).toBe(401);
  });

  it('refuses changes sent from another site', async () => {
    const { remote } = await setup();
    const { cookie } = await signIn(remote);
    const res = await remote.inject({
      method: 'POST',
      url: '/api/worlds/close',
      remoteAddress: PHONE,
      headers: { cookie, origin: 'https://evil.example', host: ORIGIN.host },
    });
    expect(res.statusCode).toBe(403);
  });

  it('only lets devices on the home network in, in local network mode', async () => {
    const { remote } = await setup('lan');
    const res = await remote.inject({ url: '/', remoteAddress: '8.8.8.8' });
    expect(res.statusCode).toBe(403);
    const internet = await buildApp({ access: 'remote', state: remote.state, mode: 'internet' });
    apps.push(internet);
    expect(
      (await internet.inject({ url: '/api/session', remoteAddress: '8.8.8.8' })).statusCode,
    ).toBe(200);
  });

  it('has no network settings for other devices', async () => {
    const { remote } = await setup();
    const call = as(remote, (await signIn(remote)).cookie);
    expect((await call('GET', '/api/host')).status).toBe(404);
    expect((await call('PATCH', '/api/host', { mode: 'offline' })).status).toBe(404);
    const settings = (await call('GET', '/api/settings')).body.settings;
    expect(settings.host).toBeUndefined();
  });
});

describe('other devices never see or choose paths on this computer', () => {
  it('gives worlds opaque ids, and opens only worlds from the recent list', async () => {
    const { local, remote } = await setup();
    const worldsDir = local.state.worldsDir;
    await local.inject({
      method: 'POST',
      url: '/api/worlds',
      headers: LOCAL,
      payload: { name: 'Aster', genre: 'blank' },
    });
    await local.inject({ method: 'POST', url: '/api/worlds/close', headers: LOCAL });

    const call = as(remote, (await signIn(remote)).cookie);
    const recent = await call('GET', '/api/worlds/recent');
    expect(JSON.stringify(recent.body)).not.toContain(worldsDir);
    const id = recent.body.recent[0].path as string;
    expect(id).toMatch(/^world:/);

    const opened = await call('POST', '/api/worlds/open', { path: id });
    expect(opened.status).toBe(200);
    expect(opened.body.current.world.name).toBe('Aster');
    expect(opened.body.current.path).toBe(id);

    expect((await call('POST', '/api/worlds/open', { path: worldsDir })).status).toBe(404);
  });

  it('creates worlds only in the worlds folder', async () => {
    const { local, remote } = await setup();
    const elsewhere = tmp();
    const call = as(remote, (await signIn(remote)).cookie);
    const res = await call('POST', '/api/worlds', {
      name: 'Brine',
      genre: 'blank',
      parentDir: elsewhere,
    });
    expect(res.status).toBe(200);
    expect(local.state.world.dir.startsWith(local.state.worldsDir)).toBe(true);
  });
});

describe('several devices on one world', () => {
  async function withWorld() {
    const s = await setup();
    const res = await s.local.inject({
      method: 'POST',
      url: '/api/worlds',
      headers: LOCAL,
      payload: { name: 'One', genre: 'blank' },
    });
    return { ...s, worldId: res.json().current.world.id as string };
  }

  it('refuses writes from a page still showing a world another device closed', async () => {
    const { local, worldId } = await withWorld();
    const ok = await local.inject({
      url: '/api/binder',
      headers: { ...LOCAL, 'x-wb-world': worldId },
    });
    expect(ok.statusCode).toBe(200);
    await local.inject({
      method: 'POST',
      url: '/api/worlds',
      headers: LOCAL,
      payload: { name: 'Two', genre: 'blank' },
    });
    const stale = await local.inject({
      method: 'POST',
      url: '/api/books',
      headers: { ...LOCAL, 'x-wb-world': worldId },
      payload: { title: 'Lost' },
    });
    expect(stale.statusCode).toBe(409);
    expect(stale.json().error).toBe('world_changed');
  });

  it('refuses to save over scene text another device changed', async () => {
    const { local } = await withWorld();
    const call = (method: 'GET' | 'POST' | 'PATCH', url: string, payload?: object) =>
      local
        .inject({ method, url, headers: LOCAL, payload })
        .then((r) => ({ status: r.statusCode, body: r.json() }));
    const book = (await call('POST', '/api/books', { title: 'B' })).body;
    const chapter = (await call('POST', '/api/chapters', { bookId: book.id, title: '' })).body;
    const scene = (await call('POST', '/api/scenes', { chapterId: chapter.id, title: '' })).body;
    const loaded = (await call('GET', `/api/scenes/${scene.id}`)).body;
    expect(loaded.contentHash).toBeTruthy();

    const doc = (text: string) => ({
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
    });
    // Device A saves on top of what it loaded: fine.
    const a = await call('PATCH', `/api/scenes/${scene.id}`, {
      content: doc('From A'),
      text: 'From A',
      baseContentHash: loaded.contentHash,
    });
    expect(a.status).toBe(200);
    // Device B still has the old text loaded.
    const b = await call('PATCH', `/api/scenes/${scene.id}`, {
      content: doc('From B'),
      text: 'From B',
      baseContentHash: loaded.contentHash,
    });
    expect(b.status).toBe(409);
    expect(b.body.error).toBe('scene_conflict');
    expect(b.body.scene.content).toEqual(doc('From A'));
    // Its next save, on top of A's text, goes through.
    const b2 = await call('PATCH', `/api/scenes/${scene.id}`, {
      content: doc('From B'),
      text: 'From B',
      baseContentHash: b.body.scene.contentHash,
    });
    expect(b2.status).toBe(200);
    // Title and status changes don't need a base.
    expect((await call('PATCH', `/api/scenes/${scene.id}`, { status: 'revised' })).status).toBe(
      200,
    );
  });

  it('reports changes made by other pages', async () => {
    const { local, remote } = await withWorld();
    const call = as(remote, (await signIn(remote)).cookie);
    const before = (await local.inject({ url: '/api/changes?client=desk', headers: LOCAL })).json();
    await remote.inject({
      method: 'POST',
      url: '/api/books',
      remoteAddress: PHONE,
      headers: { ...ORIGIN, cookie: (await signIn(remote)).cookie, 'x-wb-client': 'phone' },
      payload: { title: 'From phone' },
    });
    const after = (
      await local.inject({
        url: `/api/changes?since=${before.revision}&client=desk`,
        headers: LOCAL,
      })
    ).json();
    expect(after.foreign).toBe(true);
    expect(after.revision).toBeGreaterThan(before.revision);
    expect(
      (await call('GET', `/api/changes?since=${after.revision}&client=phone`)).body.foreign,
    ).toBe(false);
  });
});

describe('turning sharing on and off', () => {
  const port = 40_000 + Math.floor(Math.random() * 10_000);

  it('listens on the network only while shared, and needs a password first', async () => {
    const local = await createServer({ token: 'secret', dataDir: tmp(), worldsDir: tmp() });
    apps.push(local);
    const patch = (payload: object) =>
      local
        .inject({ method: 'PATCH', url: '/api/host', headers: LOCAL, payload })
        .then((r) => r.json());

    let status = await patch({ mode: 'lan', port });
    expect(status.running).toBe(false);
    expect(status.error).toMatch(/password/i);

    status = await local
      .inject({
        method: 'PUT',
        url: '/api/host/password',
        headers: LOCAL,
        payload: { password: 'correct horse' },
      })
      .then((r) => r.json());
    expect(status.running).toBe(true);
    expect((await fetch(`http://127.0.0.1:${port}/api/session`)).status).toBe(200);

    status = await patch({ mode: 'offline' });
    expect(status.running).toBe(false);
    await expect(fetch(`http://127.0.0.1:${port}/api/session`)).rejects.toThrow();
  });

  it('will not share over the internet without HTTPS', async () => {
    const local = await createServer({ token: 'secret', dataDir: tmp(), worldsDir: tmp() });
    apps.push(local);
    await local.inject({
      method: 'PUT',
      url: '/api/host/password',
      headers: LOCAL,
      payload: { password: 'correct horse' },
    });
    const status = await local
      .inject({
        method: 'PATCH',
        url: '/api/host',
        headers: LOCAL,
        payload: { mode: 'internet', port: port + 1 },
      })
      .then((r) => r.json());
    expect(status.running).toBe(false);
    expect(status.error).toMatch(/HTTPS/);
  });

  it('serves HTTPS with a certificate made on this computer', async () => {
    const local = await createServer({ token: 'secret', dataDir: tmp(), worldsDir: tmp() });
    apps.push(local);
    await local.inject({
      method: 'PUT',
      url: '/api/host/password',
      headers: LOCAL,
      payload: { password: 'correct horse' },
    });
    const status = await local
      .inject({
        method: 'PATCH',
        url: '/api/host',
        headers: LOCAL,
        payload: { mode: 'internet', https: 'self-signed', port: port + 2 },
      })
      .then((r) => r.json());
    expect(status.error).toBeNull();
    expect(status.running).toBe(true);
    expect(status.urls[0]).toMatch(/^https:/);
  }, 30_000);

  it('opens settings saved before network sharing existed', () => {
    const dir = tmp();
    writeFileSync(
      join(dir, 'settings.json'),
      JSON.stringify({ recentWorlds: [], lastWorldPath: null, appearance: { mode: 'dark' } }),
    );
    const s = new SettingsStore(dir).get();
    expect(s.appearance.mode).toBe('dark');
    expect(s.host.mode).toBe('offline');
  });
});
