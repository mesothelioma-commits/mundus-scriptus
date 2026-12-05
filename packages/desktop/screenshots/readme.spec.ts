/**
 * Takes the README screenshots: builds a demo world with made-up content in a temporary folder,
 * then saves each main screen to docs/screenshots. Run with `pnpm --filter @wb/desktop
 * screenshots` after `pnpm build`. Never touches real worlds or settings.
 */
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { _electron as electron, expect, test, type Page } from '@playwright/test';

const appDir = path.resolve(fileURLToPath(new URL('.', import.meta.url)), '..');
const outDir = path.resolve(appDir, '../../docs/screenshots');

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = any;

function api(win: Page, apiPath: string, method = 'GET', body?: unknown): Promise<Json> {
  return win.evaluate(
    async ({ apiPath, method, body }) => {
      const wb = (window as unknown as { wb: { apiBase: string; token: string } }).wb;
      const res = await fetch(`${wb.apiBase}/api${apiPath}`, {
        method,
        headers: {
          authorization: `Bearer ${wb.token}`,
          ...(body ? { 'content-type': 'application/json' } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      });
      if (!res.ok) throw new Error(`${method} ${apiPath}: ${res.status} ${await res.text()}`);
      return res.json();
    },
    { apiPath, method, body },
  );
}

const nav = (win: Page, name: string) =>
  win.getByRole('navigation', { name: 'Main' }).getByRole('button', { name, exact: true });

/** A scene's editor content and plain text from paragraphs. */
function prose(paragraphs: string[]) {
  return {
    content: {
      type: 'doc',
      content: paragraphs.map((text) => ({ type: 'paragraph', content: [{ type: 'text', text }] })),
    },
    text: paragraphs.join('\n\n'),
  };
}

const OPENING = [
  'The tide had gone out farther than anyone in Caer Linnet could remember, and it had taken the sound of the sea with it. Ysolde Varr stood at the end of the harbour wall and listened to the silence where the water should have been.',
  '“It isn’t natural,” said Bram Tolley, who had followed her out with a lantern he did not need. “Mother Ilse says the Tidewardens have been ringing the bells since midnight.”',
  '“Mother Ilse says a great many things.” Ysolde crouched and pressed her palm to the wet stones. They were cold, and under the cold was something else: a slow pull, like a breath drawn in and never let go. Far out across the flats, past the wrecks the sea had uncovered, the old Salt Road ran east toward Hollowmere.',
  'She had read tides since she was six years old. She had never read one that was waiting.',
  '“Fetch Corin,” she said. “Tell him to bring the charts. All of them.”',
  'Bram hesitated. “And if he asks why?”',
  '“Tell him the sea is holding its breath,” Ysolde said, “and I want to know what it’s waiting for.”',
];

test('README screenshots', async () => {
  test.setTimeout(240_000);
  const tmp = mkdtempSync(path.join(tmpdir(), 'ms-shots-'));
  mkdirSync(outDir, { recursive: true });
  const app = await electron.launch({
    args: [appDir],
    env: {
      ...(process.env as Record<string, string>),
      WB_DATA_DIR: path.join(tmp, 'data'),
      WB_WORLDS_DIR: path.join(tmp, 'worlds'),
    },
  });
  try {
    const win = await app.firstWindow();
    await win.setViewportSize({ width: 1440, height: 900 });
    const shot = async (name: string) => {
      await win.waitForTimeout(600); // let fonts, fits and transitions settle
      await win.screenshot({ path: path.join(outDir, `${name}.png`) });
    };

    // A fantasy world
    await win.getByLabel('World name').fill('The Salt Coast');
    await win.getByText('Fantasy', { exact: true }).click();
    await win.getByRole('button', { name: 'Create world' }).click();
    await expect(nav(win, 'Codex')).toBeVisible();

    // Codex: places, a faction, people
    const entry = (body: Json) => api(win, '/entries', 'POST', body);
    const coast = await entry({
      type: 'region',
      name: 'The Salt Coast',
      summary: 'A grey shore of tidal flats, drowned villages and bell towers.',
      fields: { climate: 'Cold, wet, windy', resources: ['Salt', 'Amber', 'Eels'] },
    });
    const caer = await entry({
      type: 'settlement',
      name: 'Caer Linnet',
      summary: 'Harbour city of bells, built on the bones of an older one.',
      parentId: coast.id,
      fields: { size: 'City', population: 24000, landmarks: ['The Bell Stair', 'Harbour wall'] },
    });
    await entry({
      type: 'region',
      name: 'Hollowmere',
      summary: 'A sunken marsh where the Salt Road ends and the old tide-temples sleep.',
      parentId: coast.id,
    });
    await entry({
      type: 'region',
      name: 'The Salt Road',
      summary: 'A causeway across the flats, passable only at the lowest tides.',
      parentId: coast.id,
    });
    const wardens = await entry({
      type: 'faction',
      name: 'The Tidewardens',
      aliases: ['Tidewardens'],
      summary: 'Bell-ringers sworn to warn the coast when the sea turns strange.',
      fields: { kind: 'Order' },
    });
    const ysolde = await entry({
      type: 'character',
      name: 'Ysolde Varr',
      aliases: ['Ysolde'],
      summary: 'Exiled tide-reader who hears what the sea is about to do.',
      tags: ['point of view'],
      fields: {
        role: 'Protagonist',
        age: '29',
        pronouns: 'she/her',
        occupation: 'Tide-reader',
        home: caer.id,
        affiliations: [wardens.id],
        appearance:
          'Tall and salt-weathered, with ink-stained fingers and a brass tide-glass on a cord.',
        personality: 'Patient with the sea, impatient with people. Dry, watchful, stubborn.',
        wants: 'To be let back into the Tidewardens on her own terms.',
        fears: 'That the gift that cost her everything is wrong this time.',
        backstory:
          'Cast out of the order for ringing the bells on a calm night. Three days later the Long Wave took the lower town.',
      },
    });
    const corin = await entry({
      type: 'character',
      name: 'Corin Ashdown',
      aliases: ['Corin'],
      summary: 'Chartmaker who keeps every tide table since the founding.',
      fields: { role: 'Deuteragonist', occupation: 'Chartmaker', home: caer.id },
    });
    const ilse = await entry({
      type: 'character',
      name: 'Mother Ilse',
      summary: 'Head of the Tidewardens, and the one who cast Ysolde out.',
      fields: { role: 'Antagonist', affiliations: [wardens.id] },
    });
    await entry({
      type: 'character',
      name: 'Bram Tolley',
      aliases: ['Bram'],
      summary: 'Harbour boy who follows Ysolde everywhere.',
      fields: { role: 'Supporting', home: caer.id },
    });
    await api(win, '/relations', 'POST', { fromId: ilse.id, toId: ysolde.id, label: 'exiled' });
    await api(win, '/relations', 'POST', {
      fromId: corin.id,
      toId: ysolde.id,
      label: 'old friend',
    });
    await api(win, `/factions/${wardens.id}/members`, 'POST', {
      entryId: ilse.id,
      role: 'Mother of Bells',
    });

    // Family: Ysolde's parents and sister
    const fam = (id: string, body: Json) => api(win, `/family/${id}/relatives`, 'POST', body);
    const mother = await fam(ysolde.id, { relation: 'parent', name: 'Maren Varr' });
    const motherId = mother.id ?? mother.entry?.id ?? mother.created?.id;
    await fam(ysolde.id, { relation: 'parent', name: 'Tobin Varr' });
    await fam(ysolde.id, { relation: 'sibling', name: 'Wenna Varr' });
    if (motherId) await fam(motherId, { relation: 'parent', name: 'Old Hester' });

    const summaries: Record<string, string> = {
      'Maren Varr': 'Ysolde’s mother, a net-mender who never speaks of the Long Wave.',
      'Tobin Varr': 'Ysolde’s father, lost at sea when she was twelve.',
      'Wenna Varr': 'Ysolde’s younger sister, apprenticed to the Tidewardens.',
      'Old Hester': 'Ysolde’s grandmother, the last tide-reader before her.',
    };
    for (const e of (await api(win, '/entries?type=character')).entries as Json[]) {
      const summary = summaries[e.name];
      if (summary) await api(win, `/entries/${e.id}`, 'PATCH', { summary });
    }

    // Magic system and a technology tree
    await api(win, '/magic/systems', 'POST', { name: 'Tidecraft', archetype: 'elemental' });
    await api(win, '/technology/starter', 'POST', {});

    // Manuscript: a book with chapters and an opening scene
    const binder = await api(win, '/binder');
    const book = binder.books[0];
    await api(win, `/books/${book.id}`, 'PATCH', {
      title: 'The Salt Road',
      wordGoal: 90000,
      synopsis:
        'When the sea draws back and does not return, an exiled tide-reader must cross the flats to find out why.',
    });
    const ch1 = book.chapters[0];
    await api(win, `/chapters/${ch1.id}`, 'PATCH', { title: 'Low Water' });
    const sc1 = ch1.scenes[0];
    await api(win, `/scenes/${sc1.id}`, 'PATCH', {
      title: 'The Harbour Wall',
      status: 'revised',
      povEntryId: ysolde.id,
      synopsis: 'The tide goes out and does not come back.',
      ...prose(OPENING),
    });
    for (const title of ['The Chartmaker', 'Bells at Midnight']) {
      await api(win, '/scenes', 'POST', { chapterId: ch1.id, title });
    }
    for (const title of ['The Flats', 'Drowned Villages', 'Hollowmere']) {
      const ch = await api(win, '/chapters', 'POST', { bookId: book.id, title });
      await api(win, '/scenes', 'POST', { chapterId: ch.id, title: '' });
    }

    await win.reload();
    await expect(nav(win, 'Manuscript')).toBeVisible();

    // 1. Writing
    await nav(win, 'Manuscript').click();
    const shelf = win.getByRole('button', { name: 'Open The Salt Road' });
    await expect(win.locator('.manuscript-editor').or(shelf)).toBeVisible();
    if (await shelf.isVisible()) await shelf.click();
    await expect(win.locator('.manuscript-editor')).toContainText('harbour wall');
    await expect(win.locator('.entity-detected').first()).toBeVisible();
    await shot('writing');

    // 2. Codex
    await nav(win, 'Codex').click();
    await win
      .getByRole('button', { name: /^Characters/ })
      .first()
      .click();
    await expect(win.getByText('Ysolde Varr').first()).toBeVisible();
    await shot('codex');
    await win.getByText('Ysolde Varr', { exact: true }).first().click();
    await expect(win.getByRole('article', { name: 'Ysolde Varr' })).toBeVisible();
    await shot('character');

    // 3. Tools
    await nav(win, 'Tools').click();
    await shot('tools');
    await win.getByRole('button', { name: /Magic systems/ }).click();
    await win.getByText('Tidecraft').first().click();
    await win
      .getByRole('tab', { name: 'Schools' })
      .or(win.getByRole('button', { name: 'Schools', exact: true }))
      .first()
      .click();
    await shot('magic-system');

    await nav(win, 'Tools').click();
    await nav(win, 'Tools').click();
    await win.getByRole('button', { name: /^Family trees/ }).click();
    await shot('family-tree');

    await nav(win, 'Tools').click();
    await nav(win, 'Tools').click();
    await win.getByRole('button', { name: /^Technology/ }).click();
    await expect(win.locator('.react-flow__node').first()).toBeVisible();
    await shot('technology');

    // 4. Writing again, in a dark theme
    await win.getByRole('button', { name: 'Appearance' }).click();
    await win.getByRole('button', { name: /Ember/ }).click();
    await win.getByRole('button', { name: 'Use for dark mode', exact: true }).click();
    await win.getByRole('radio', { name: 'Dark' }).click();
    await win.keyboard.press('Escape');
    await nav(win, 'Manuscript').click();
    const shelfAgain = win.getByRole('button', { name: 'Open The Salt Road' });
    if (await shelfAgain.isVisible()) await shelfAgain.click();
    await expect(win.locator('.manuscript-editor')).toBeVisible();
    await shot('writing-dark');
  } finally {
    await app.close();
    try {
      rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
    } catch {
      // Best effort: Windows may still hold Electron cache files.
    }
  }
});
