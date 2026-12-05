import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createServer, type App, type ServerOptions } from './index.js';

let app: App;
const dirs: string[] = [];

afterEach(async () => {
  await app?.close();
  while (dirs.length) rmSync(dirs.pop()!, { recursive: true, force: true });
});

function tmp() {
  const d = mkdtempSync(join(tmpdir(), 'wb-server-'));
  dirs.push(d);
  return d;
}

async function start(extra: Partial<ServerOptions> = {}) {
  app = await createServer({ token: 'secret', dataDir: tmp(), worldsDir: tmp(), ...extra });
  return app;
}

const auth = { authorization: 'Bearer secret' };

async function call(
  method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE',
  url: string,
  payload?: object,
) {
  const res = await app.inject({ method, url, headers: auth, payload });
  return { status: res.statusCode, body: res.json() };
}

describe('auth and transport', () => {
  it('rejects API calls without the token', async () => {
    await start();
    expect((await app.inject({ url: '/api/health' })).statusCode).toBe(401);
  });

  it('rejects API calls with the wrong token', async () => {
    await start();
    const res = await app.inject({ url: '/api/health', headers: { authorization: 'Bearer nope' } });
    expect(res.statusCode).toBe(401);
  });

  it('answers health checks with the right token', async () => {
    await start();
    expect(await call('GET', '/api/health')).toEqual({
      status: 200,
      body: { ok: true, app: 'Mundus Scriptus' },
    });
  });

  it('allows CORS preflight only from configured dev origins', async () => {
    await start({ devOrigins: ['http://localhost:5173'] });
    const preflight = (origin: string) =>
      app.inject({
        method: 'OPTIONS',
        url: '/api/health',
        headers: { origin, 'access-control-request-method': 'GET' },
      });
    const ok = await preflight('http://localhost:5173');
    expect(ok.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    const bad = await preflight('https://evil.example');
    expect(bad.headers['access-control-allow-origin']).toBeUndefined();
  });
});

describe('worlds API', () => {
  it('says clearly when no world is open', async () => {
    await start();
    expect(await call('GET', '/api/worlds/current')).toEqual({
      status: 200,
      body: { current: null },
    });
    const res = await call('GET', '/api/binder');
    expect(res.status).toBe(409);
    expect(res.body.error).toBe('no_world');
  });

  it('creates, closes and reopens a world, remembering it as recent', async () => {
    const worldsDir = tmp();
    await start({ worldsDir });
    const created = await call('POST', '/api/worlds', { name: 'Hollowmere', genre: 'fantasy' });
    expect(created.status).toBe(200);
    const path = created.body.current.path as string;
    expect(path.startsWith(worldsDir)).toBe(true);

    await call('POST', '/api/worlds/close');
    const recent = await call('GET', '/api/worlds/recent');
    expect(recent.body.recent[0]).toMatchObject({ name: 'Hollowmere', path });

    const reopened = await call('POST', '/api/worlds/open', { path });
    expect(reopened.body.current.world.name).toBe('Hollowmere');
  });

  it('reopens the last world on startup when asked', async () => {
    const dataDir = tmp();
    await start({ dataDir });
    await call('POST', '/api/worlds', { name: 'Again', genre: 'blank' });
    await app.close();
    await start({ dataDir, reopenLastWorld: true });
    expect((await call('GET', '/api/worlds/current')).body.current.world.name).toBe('Again');
  });

  it('validates input with readable messages', async () => {
    await start();
    const res = await call('POST', '/api/worlds', { name: '  ', genre: 'fantasy' });
    expect(res.status).toBe(400);
    expect(res.body.message).toBe('Give it a name');
  });
});

describe('manuscript and codex API', () => {
  it('writes a scene and finds it by search', async () => {
    await start();
    await call('POST', '/api/worlds', { name: 'W', genre: 'fantasy' });
    const { body } = await call('GET', '/api/binder');
    const sceneId = body.books[0].chapters[0].scenes[0].id;
    const saved = await call('PATCH', `/api/scenes/${sceneId}`, {
      text: 'The bells of Caer Linnet rang.',
      content: { type: 'doc' },
    });
    expect(saved.body.wordCount).toBe(6);
    const hits = await call('GET', '/api/search?q=linnet');
    expect(hits.body.hits.map((h: { id: string }) => h.id)).toEqual([sceneId]);
  });

  it('tracks where entries appear, from links and from names in the text', async () => {
    await start();
    await call('POST', '/api/worlds', { name: 'W', genre: 'fantasy' });
    const sceneId = (await call('GET', '/api/binder')).body.books[0].chapters[0].scenes[0].id;
    const ysolde = (
      await call('POST', '/api/entries', {
        type: 'character',
        name: 'Ysolde Varr',
        aliases: ['Ysolde'],
      })
    ).body;
    const doc = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'entityLink', attrs: { id: ysolde.id, label: 'Ysolde' } },
            { type: 'text', text: ' rode to Caer Linnet.' },
          ],
        },
      ],
    };
    await call('PATCH', `/api/scenes/${sceneId}`, {
      content: doc,
      text: 'Ysolde rode to Caer Linnet.',
    });
    expect((await call('GET', `/api/entries/${ysolde.id}`)).body.appearances).toMatchObject([
      { sceneId, count: 1 },
    ]);

    // An entry created after the text was written is found in it right away.
    const city = (await call('POST', '/api/entries', { type: 'settlement', name: 'Caer Linnet' }))
      .body;
    expect((await call('GET', `/api/entries/${city.id}`)).body.appearances).toMatchObject([
      { sceneId, count: 1 },
    ]);
  });

  it('creates entries with relations and reports missing ones', async () => {
    await start();
    await call('POST', '/api/worlds', { name: 'W', genre: 'fantasy' });
    const a = await call('POST', '/api/entries', { type: 'character', name: 'Ysolde' });
    const b = await call('POST', '/api/entries', { type: 'faction', name: 'Brine Court' });
    await call('POST', '/api/relations', {
      fromId: a.body.id,
      toId: b.body.id,
      label: 'exiled from',
    });
    const detail = await call('GET', `/api/entries/${a.body.id}`);
    expect(detail.body.entry.name).toBe('Ysolde');
    expect(detail.body.relations).toHaveLength(1);
    expect((await call('GET', '/api/entries/nope')).status).toBe(404);
    expect((await call('POST', '/api/entries', { type: 'unknown', name: 'X' })).status).toBe(404);
  });

  it('stores images and serves them only with the session token', async () => {
    await start();
    await call('POST', '/api/worlds', { name: 'W', genre: 'blank' });
    const png =
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
    const up = await call('POST', '/api/assets', { dataUrl: `data:image/png;base64,${png}` });
    expect(up.body.name).toMatch(/^[0-9a-f-]{36}\.png$/);

    const ok = await app.inject({ url: `/api/assets/${up.body.name}?t=secret` });
    expect(ok.statusCode).toBe(200);
    expect(ok.headers['content-type']).toBe('image/png');
    expect((await app.inject({ url: `/api/assets/${up.body.name}` })).statusCode).toBe(401);
    expect((await app.inject({ url: `/api/assets/${up.body.name}?t=wrong` })).statusCode).toBe(401);
    expect((await app.inject({ url: '/api/assets/..%2Fworld.sqlite?t=secret' })).statusCode).toBe(
      400,
    );
    expect(
      (await call('POST', '/api/assets', { dataUrl: 'data:text/html;base64,PGgxPg==' })).status,
    ).toBe(400);
  });

  it('changes only the appearance fields that were sent', async () => {
    await start();
    await call('PATCH', '/api/settings/appearance', {
      mode: 'dark',
      customThemes: [{ id: 'mine', name: 'Mine', mode: 'dark', tokens: {} }],
    });
    const res = await call('PATCH', '/api/settings/appearance', { darkThemeId: 'mine' });
    expect(res.body.settings.appearance).toMatchObject({
      mode: 'dark',
      darkThemeId: 'mine',
      lightThemeId: 'atlas',
    });
    expect(res.body.settings.appearance.customThemes).toHaveLength(1);
  });

  it('stores appearance settings and blocks fake presets', async () => {
    await start();
    const res = await call('PATCH', '/api/settings/appearance', {
      mode: 'dark',
      customThemes: [
        { id: 'mine', name: 'Mine', mode: 'dark', builtIn: true, tokens: { accent: '#ff8800' } },
        { id: 'atlas', name: 'Fake', mode: 'light', tokens: {} },
      ],
    });
    expect(res.body.settings.appearance.mode).toBe('dark');
    expect(res.body.settings.appearance.customThemes).toEqual([
      { id: 'mine', name: 'Mine', mode: 'dark', builtIn: false, tokens: { accent: '#ff8800' } },
    ]);
  });
});

describe('export and import API', () => {
  it('exports a world and imports it back as a new, open world', async () => {
    await start();
    await call('POST', '/api/worlds', { name: 'Exported', genre: 'fantasy' });
    await call('POST', '/api/entries', { type: 'character', name: 'Ysolde' });
    const res = await app.inject({ url: '/api/export/world', headers: auth });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-disposition']).toContain('Exported.worldzip');
    const imported = await app.inject({
      method: 'POST',
      url: '/api/worlds/import',
      headers: { ...auth, 'content-type': 'application/zip' },
      payload: res.rawPayload,
    });
    expect(imported.statusCode).toBe(200);
    expect(imported.json().current.path).toMatch(/Exported 2\.world$/);
    const entries = await call('GET', '/api/entries?type=character');
    expect(entries.body.entries.map((e: { name: string }) => e.name)).toEqual(['Ysolde']);
  });

  it('serves EPUB, codex Markdown and print data', async () => {
    await start();
    await call('POST', '/api/worlds', { name: 'Ünïcode World', genre: 'blank' });
    const book = (await call('GET', '/api/binder')).body.books[0];
    const epub = await app.inject({
      url: `/api/export/books/${book.id}/epub?author=Me`,
      headers: auth,
    });
    expect(epub.headers['content-type']).toBe('application/epub+zip');
    expect(epub.rawPayload.subarray(30, 38).toString()).toBe('mimetype');
    const codex = await app.inject({ url: '/api/export/codex', headers: auth });
    expect(codex.headers['content-disposition']).toContain("filename*=UTF-8''%C3%9Cn%C3%AFcode");
    const print = (await call('GET', `/api/export/books/${book.id}/print`)).body;
    expect(print).toMatchObject({ title: 'Book one', chapters: [], contents: true });
    expect(print.copyright[0]).toMatch(/^Copyright ©/);
    expect(print.css).toContain('.chapter-title');

    const docx = await app.inject({
      url: `/api/export/books/${book.id}/docx?layout=book&size=6x9&font=Garamond`,
      headers: auth,
    });
    expect(docx.statusCode).toBe(200);
    expect(docx.headers['content-type']).toBe(
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    );
    expect(docx.rawPayload.subarray(0, 2).toString()).toBe('PK');
    const manuscript = await app.inject({
      url: `/api/export/books/${book.id}/docx`,
      headers: auth,
    });
    expect(manuscript.headers['content-disposition']).toContain('(manuscript).docx');
  });

  it('merges book details and keeps chapter numbering choices', async () => {
    await start();
    await call('POST', '/api/worlds', { name: 'Details', genre: 'blank' });
    const book = (await call('GET', '/api/binder')).body.books[0];
    await call('PATCH', `/api/books/${book.id}`, { details: { author: 'A. Writer' } });
    await call('PATCH', `/api/books/${book.id}`, {
      details: { dedication: 'For Mo.' },
      layout: 'manuscript',
    });
    const after = (await call('GET', '/api/binder')).body.books[0];
    expect(after.details).toMatchObject({ author: 'A. Writer', dedication: 'For Mo.' });
    expect(after.layout).toBe('manuscript');
    const bad = await call('PATCH', `/api/books/${book.id}`, { layout: 'poster' });
    expect(bad.status).toBe(400);

    const chapter = await call('POST', '/api/chapters', { bookId: book.id, title: '' });
    expect(chapter.body).toMatchObject({ title: '', numbered: true });
    const renamed = await call('PATCH', `/api/chapters/${chapter.body.id}`, {
      title: 'Prologue',
      numbered: false,
    });
    expect(renamed.body).toMatchObject({ title: 'Prologue', numbered: false });
  });

  it('saves comments and which tools a world uses', async () => {
    await start();
    await call('POST', '/api/worlds', { name: 'Notes', genre: 'blank' });
    const scene = (await call('GET', '/api/binder')).body.books[0].chapters[0].scenes[0];
    const made = await call('POST', '/api/comments', {
      id: '22222222-2222-4222-8222-222222222222',
      sceneId: scene.id,
      quote: 'salt road',
      body: 'Name it?',
    });
    expect(made.body).toMatchObject({ body: 'Name it?', resolved: false });
    await call('PATCH', `/api/comments/${made.body.id}`, { resolved: true });
    expect((await call('GET', `/api/comments?sceneId=${scene.id}`)).body.comments[0].resolved).toBe(
      true,
    );
    expect((await call('DELETE', `/api/comments/${made.body.id}`)).status).toBe(200);
    expect((await call('GET', '/api/comments')).body.comments).toEqual([]);

    expect((await call('GET', '/api/tools')).body).toEqual({ disabled: [] });
    expect((await call('PUT', '/api/tools', { disabled: ['magic'] })).body).toEqual({
      disabled: ['magic'],
    });
    expect((await call('PUT', '/api/tools', { disabled: ['dragons'] })).status).toBe(400);

    expect((await call('GET', '/api/highlights')).body).toEqual({ types: {}, offEntries: [] });
    const highlights = {
      types: { character: { off: false, color: '#aa3344' }, place: { off: true } },
      offEntries: ['e1'],
    };
    expect((await call('PUT', '/api/highlights', highlights)).body).toEqual(highlights);
    expect((await call('GET', '/api/highlights')).body).toEqual(highlights);
    expect(
      (await call('PUT', '/api/highlights', { types: { place: { color: 'red' } } })).status,
    ).toBe(400);

    // Brainstorms
    const card = await call('POST', '/api/brainstorm', { kind: 'scene', data: { goal: 'Run' } });
    expect(card.body.data).toMatchObject({ goal: 'Run', decision: '' });
    const patched = await call('PATCH', `/api/brainstorm/${card.body.id}`, {
      dataPatch: { decision: 'Stay' },
    });
    expect(patched.body.data).toMatchObject({ goal: 'Run', decision: 'Stay' });
    expect(
      (await call('PATCH', `/api/brainstorm/${card.body.id}`, { dataPatch: { present: 'x' } }))
        .status,
    ).toBe(400);
    expect((await call('POST', '/api/brainstorm', { kind: 'dream' })).status).toBe(400);
    expect((await call('GET', '/api/brainstorm?kind=scene')).body.brainstorms).toHaveLength(1);
    expect((await call('GET', '/api/brainstorm?kind=board')).body.brainstorms).toHaveLength(0);
    expect((await call('DELETE', `/api/brainstorm/${card.body.id}`)).status).toBe(200);
    expect((await call('GET', `/api/brainstorm/${card.body.id}`)).status).toBe(404);

    // Blank worlds get full characters.
    const templates = (await call('GET', '/api/templates')).body.templates;
    const character = templates.find((t: { type: string }) => t.type === 'character');
    expect(character.fields.map((f: { key: string }) => f.key)).toEqual(
      expect.arrayContaining(['appearance', 'personality', 'backstory']),
    );
  });

  it('saves drafts, exports any version or a mix, and copies a draft back', async () => {
    await start();
    await call('POST', '/api/worlds', { name: 'Drafts', genre: 'blank' });
    const book = (await call('GET', '/api/binder')).body.books[0];
    const chapter = book.chapters[0];
    const scene = chapter.scenes[0];
    const save = (text: string) =>
      call('PATCH', `/api/scenes/${scene.id}`, {
        text,
        content: {
          type: 'doc',
          content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
        },
      });
    await save('First draft words.');
    const made = await call('POST', `/api/books/${book.id}/drafts`, { note: 'Before edits' });
    expect(made.body).toMatchObject({ name: 'Draft 1', note: 'Before edits', wordCount: 3 });
    await save('Second draft words.');

    const list = (await call('GET', `/api/books/${book.id}/drafts`)).body.drafts;
    expect(list.map((d: { name: string }) => d.name)).toEqual(['Draft 1']);
    expect((await call('GET', `/api/drafts/${made.body.id}`)).body.snapshot.chapters).toHaveLength(
      1,
    );
    expect((await call('PATCH', `/api/drafts/${made.body.id}`, { name: 'Alpha' })).body.name).toBe(
      'Alpha',
    );

    const print = async (q: string) =>
      (await call('GET', `/api/export/books/${book.id}/print?${q}`)).body.chapters[0].html;
    expect(await print('')).toContain('Second draft');
    expect(await print(`version=${made.body.id}`)).toContain('First draft');
    const mix = encodeURIComponent(JSON.stringify({ [chapter.id]: made.body.id }));
    expect(await print(`mix=${mix}`)).toContain('First draft');
    expect((await call('GET', `/api/export/books/${book.id}/print?mix=nope`)).status).toBe(400);
    expect((await call('GET', `/api/export/books/${book.id}/print?version=nope`)).status).toBe(404);

    const docx = await app.inject({
      method: 'GET',
      url: `/api/export/books/${book.id}/docx?version=${made.body.id}`,
      headers: auth,
    });
    expect(docx.headers['content-disposition']).toContain('(Alpha)');

    const restored = await call('POST', `/api/drafts/${made.body.id}/restore`, {
      sceneId: scene.id,
    });
    expect(restored.body.sceneIds).toEqual([scene.id]);
    expect((await call('GET', `/api/scenes/${scene.id}`)).body.wordCount).toBe(3);
    expect((await call('GET', `/api/books/${book.id}/drafts`)).body.drafts).toHaveLength(2);
    expect((await call('DELETE', `/api/drafts/${made.body.id}`)).status).toBe(200);
  });

  it('runs the Factions and Family trees tools', async () => {
    await start();
    await call('POST', '/api/worlds', { name: 'Houses', genre: 'blank' });
    expect((await call('GET', '/api/factions')).body.factions).toEqual([]);
    const crown = (
      await call('POST', '/api/factions', { name: 'Crown', kind: 'Kingdom or nation' })
    ).body;
    const march = (await call('POST', '/api/factions', { name: 'March' })).body;
    expect(
      (
        await call('PUT', `/api/factions/${crown.id}/standings/${march.id}`, {
          stance: 'Overlord of',
        })
      ).status,
    ).toBe(200);
    const marchNow = (await call('GET', `/api/entries/${march.id}`)).body.entry;
    expect(marchNow.fields.standings).toEqual([
      { factionId: crown.id, stance: 'Vassal of', note: '' },
    ]);
    expect(
      (await call('PUT', `/api/factions/${crown.id}/standings/${march.id}`, { stance: 'Besties' }))
        .status,
    ).toBe(400);

    const ada = (await call('POST', '/api/entries', { type: 'character', name: 'Ada Vael' })).body;
    const member = (
      await call('POST', `/api/factions/${crown.id}/members`, { entryId: ada.id, role: 'Queen' })
    ).body;
    expect(member).toMatchObject({ role: 'Queen', status: 'Active' });
    await call('PATCH', `/api/factions/${crown.id}/members/${member.id}`, { status: 'Former' });
    expect((await call('DELETE', `/api/factions/${crown.id}/members/${member.id}`)).status).toBe(
      200,
    );

    const kid = (
      await call('POST', `/api/family/${ada.id}/relatives`, { relation: 'child', name: 'Bel Vael' })
    ).body;
    expect(kid.fields.family.parents).toEqual([{ entryId: ada.id, kind: 'Birth' }]);
    expect((await call('PUT', `/api/family/${ada.id}/parents/${kid.id}`, {})).status).toBe(409);
    expect(
      (await call('POST', `/api/family/${ada.id}/relatives`, { relation: 'sibling', name: 'X' }))
        .status,
    ).toBe(409);
    const consort = (await call('POST', '/api/entries', { type: 'character', name: 'Cal' })).body;
    await call('PUT', `/api/family/${ada.id}/partners/${consort.id}`, { kind: 'Widowed' });
    expect(
      (await call('GET', `/api/entries/${consort.id}`)).body.entry.fields.family.partners,
    ).toEqual([{ entryId: ada.id, kind: 'Widowed', note: '' }]);
    await call('DELETE', `/api/family/${consort.id}/partners/${ada.id}`);
    expect((await call('GET', `/api/entries/${ada.id}`)).body.entry.fields.family.partners).toEqual(
      [],
    );
  });

  it('rejects junk imports with a clear message', async () => {
    await start();
    const res = await app.inject({
      method: 'POST',
      url: '/api/worlds/import',
      headers: { ...auth, 'content-type': 'application/zip' },
      payload: Buffer.from('junk'),
    });
    expect(res.statusCode).toBe(409);
    expect(res.json().message).toBe('That file is not a world archive.');
  });
});

describe('timeline API', () => {
  it('sets up on first use, and manages calendars and events', async () => {
    await start();
    await call('POST', '/api/worlds', { name: 'W', genre: 'fantasy' });
    const first = await call('GET', '/api/timeline');
    expect(first.body.calendars).toHaveLength(1);
    expect(first.body.events).toEqual([]);

    const cal = first.body.calendars[0];
    const bad = await call('PUT', `/api/calendars/${cal.id}`, {
      name: 'X',
      def: { ...cal.def, months: [] },
    });
    expect(bad.status).toBe(400);
    expect(bad.body.message).toBe('A calendar needs at least one month');

    await call('POST', '/api/entries', {
      type: 'timeline-event',
      name: 'The Drowning',
      fields: { start: 10 },
    });
    expect(
      (await call('GET', '/api/timeline')).body.events.map((e: { name: string }) => e.name),
    ).toEqual(['The Drowning']);
    expect((await call('DELETE', `/api/calendars/${cal.id}`)).status).toBe(409);
  });
});

describe('economy API', () => {
  it('sets up on first use and validates settings', async () => {
    await start();
    await call('POST', '/api/worlds', { name: 'W', genre: 'fantasy' });
    const eco = await call('GET', '/api/economy');
    expect(eco.body.currencies.map((c: { name: string }) => c.name)).toEqual(['Crown']);
    expect(eco.body.settings.costOfLiving.length).toBeGreaterThan(5);
    const bad = await call('PUT', '/api/economy/settings', {
      referenceCurrencyId: null,
      costOfLiving: [{ id: 'x', item: '', price: null }],
    });
    expect(bad.status).toBe(400);
    const ok = await call('PUT', '/api/economy/settings', {
      ...eco.body.settings,
      costOfLiving: [],
    });
    expect(ok.body.costOfLiving).toEqual([]);
  });
});

describe('governments API', () => {
  it('creates a government from a form and returns its offices', async () => {
    await start();
    await call('POST', '/api/worlds', { name: 'W', genre: 'fantasy' });
    const list = await call('GET', '/api/governments');
    expect(list.body.archetypes.map((a: { id: string }) => a.id)).toContain('republic');
    const gov = await call('POST', '/api/governments', {
      name: 'The Salt Republic',
      archetype: 'republic',
    });
    const detail = await call('GET', `/api/governments/${gov.body.id}`);
    expect(detail.body.offices.map((o: { name: string }) => o.name)).toContain('Senate');
    expect((await call('POST', '/api/governments', { name: 'X', archetype: 'nope' })).status).toBe(
      404,
    );
    expect((await call('DELETE', `/api/governments/${gov.body.id}`)).status).toBe(200);
  });
});

describe('settlements API', () => {
  it('lists settlements and returns districts', async () => {
    await start();
    await call('POST', '/api/worlds', { name: 'W', genre: 'fantasy' });
    const first = await call('GET', '/api/settlements');
    expect(first.body).toMatchObject({
      settlements: [],
      settlementType: 'settlement',
      genre: 'fantasy',
    });
    const city = await call('POST', '/api/entries', { type: 'settlement', name: 'Caer Linnet' });
    await call('POST', '/api/entries', { type: 'district', name: 'Docks', parentId: city.body.id });
    const detail = await call('GET', `/api/settlements/${city.body.id}`);
    expect(detail.body.districts.map((d: { name: string }) => d.name)).toEqual(['Docks']);
  });
});

describe('technology API', () => {
  it('sets up eras, adds a starter tree and validates settings', async () => {
    await start();
    await call('POST', '/api/worlds', { name: 'W', genre: 'scifi' });
    const first = await call('GET', '/api/technology');
    expect(first.body.settings.eras[0].name).toBe('Pre-spaceflight');
    expect((await call('POST', '/api/technology/starter')).body.added).toBeGreaterThan(3);
    expect(
      (await call('GET', '/api/technology')).body.technologies.map((t: { name: string }) => t.name),
    ).toContain('Jump drive');
    expect(
      (await call('PUT', '/api/technology/settings', { eras: [{ id: 'x', name: '' }] })).status,
    ).toBe(400);
  });
});
