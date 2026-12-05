import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  _electron as electron,
  expect,
  test,
  type ElectronApplication,
  type Page,
} from '@playwright/test';

// No trailing separator: on Windows `"...\desktop\"` would escape the closing quote.
const appDir = path.resolve(fileURLToPath(new URL('.', import.meta.url)), '..');
// A 2x2 PNG: enough to exercise map upload.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGNgYGD4z8DAwMDAwMDAAAANBAIBKbQ+JQAAAABJRU5ErkJggg==',
  'base64',
);

let tmp: string;
let env: Record<string, string>;

test.beforeAll(() => {
  tmp = mkdtempSync(path.join(tmpdir(), 'wb-e2e-'));
  env = {
    ...(process.env as Record<string, string>),
    WB_DATA_DIR: path.join(tmp, 'data'),
    WB_WORLDS_DIR: path.join(tmp, 'worlds'),
    WB_PDF_PATH: path.join(tmp, 'book.pdf'),
  };
});
// Windows can hold Electron cache files briefly after exit; retry the cleanup.
test.afterAll(() => {
  try {
    rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
  } catch {
    // Best effort: it is a temp folder, and Windows may still hold Electron cache files.
  }
});

/** A section button in the main sidebar (tools also have 'Tools' back buttons). */
const nav = (win: Page, name: string) =>
  win.getByRole('navigation', { name: 'Main' }).getByRole('button', { name, exact: true });

async function launch(): Promise<{ app: ElectronApplication; win: Page }> {
  // Set WB_E2E_EXE to a packaged Mundus Scriptus.exe to test the real build instead of dist/.
  const exe = process.env.WB_E2E_EXE;
  const app = await electron.launch(exe ? { executablePath: exe, env } : { args: [appDir], env });
  const win = await app.firstWindow();
  await win.setViewportSize({ width: 1440, height: 900 });
  return { app, win };
}

/** Go to the Manuscript and get to the writing, from the bookshelf if it shows. */
async function openWriting(win: Page) {
  await nav(win, 'Manuscript').click();
  const shelf = win.getByRole('button', { name: 'Open Book one' });
  await expect(win.locator('.manuscript-editor').or(shelf)).toBeVisible();
  if (await shelf.isVisible()) await shelf.click();
  await expect(win.locator('.manuscript-editor')).toBeVisible();
}

/** Loose JSON from the API; tests assert on its shape. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = any;

/** Call the local API from inside the page, with the session token. */
function api(
  win: Page,
  apiPath: string,
  init: { method?: string; body?: unknown; raw?: boolean } = {},
): Promise<Json> {
  return win.evaluate(
    async ({ apiPath, init }) => {
      const wb = (window as unknown as { wb: { apiBase: string; token: string } }).wb;
      const res = await fetch(`${wb.apiBase}/api${apiPath}`, {
        method: init.method ?? 'GET',
        headers: {
          authorization: `Bearer ${wb.token}`,
          ...(init.body ? { 'content-type': 'application/json' } : {}),
        },
        body: init.body ? JSON.stringify(init.body) : undefined,
      });
      if (init.raw) return Array.from(new Uint8Array(await res.arrayBuffer()));
      return res.json();
    },
    { apiPath, init },
  );
}

test('writing a novel and building its world, end to end', async () => {
  test.setTimeout(180_000);
  const { app, win } = await launch();

  // Create a world
  await win.getByLabel('World name').fill('Hollowmere');
  await win.getByText('Fantasy', { exact: true }).click();
  await win.getByRole('button', { name: 'Create world' }).click();
  await expect(win.getByRole('navigation', { name: 'Main' })).toBeVisible();

  // A character in the codex
  await nav(win, 'Codex').click();
  await win.getByRole('button', { name: 'New entry', exact: true }).first().click();
  await win.getByRole('dialog').getByLabel('Name', { exact: true }).fill('Ysolde Varr');
  await win
    .getByRole('dialog')
    .getByLabel('Type', { exact: true })
    .selectOption({ label: 'Character' });
  await win.getByRole('button', { name: 'Create entry' }).click();
  await win.getByLabel('Summary').fill('Exiled tide-reader.');
  await expect(win.getByText('Saving…')).toBeHidden({ timeout: 5000 });

  // A photo on the entry, shown on its page and on its card
  await win
    .getByRole('article', { name: 'Ysolde Varr' })
    .locator('input[type=file]')
    .setInputFiles({ name: 'ysolde.png', mimeType: 'image/png', buffer: PNG });
  const photo = win.getByRole('img', { name: 'Picture of Ysolde Varr' });
  await expect(photo).toBeVisible();
  await expect
    .poll(() => photo.evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBeGreaterThan(0);
  await win.getByRole('button', { name: /All entries/ }).click();
  const cardPhoto = win.getByTestId('card-photo');
  await expect(cardPhoto).toBeVisible();
  await expect
    .poll(() => cardPhoto.evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBeGreaterThan(0);

  // Write, with name detection and an @mention
  // The Manuscript area opens on the bookshelf; a book's cover opens it for writing.
  await win.getByRole('button', { name: 'Manuscript', exact: true }).first().click();
  await win.getByRole('button', { name: 'Open Book one' }).click();
  const editor = win.locator('.manuscript-editor');
  await editor.click();
  await win.keyboard.type('Ysolde Varr walked the salt road. Later ');
  await expect(win.locator('.entity-detected')).toHaveCount(1);
  await win.keyboard.type('@Ysol');
  await expect(win.getByRole('listbox', { name: 'Codex entries' })).toBeVisible();
  await win.keyboard.press('Enter');
  await expect(win.locator('.entity-mention')).toHaveCount(1);
  await win.keyboard.type('slept.');
  await expect(win.getByTestId('save-state')).toHaveText(/Saved/, { timeout: 5000 });
  await expect(win.getByTestId('scene-words')).toHaveText('Scene: 10 words');

  // Chapters and scenes are numbered by the app; titles are the writer's own
  const binderNav = win.getByRole('navigation', { name: 'Manuscript' });
  await expect(binderNav.getByRole('button', { name: 'Chapter 1', exact: true })).toBeVisible();
  await expect(win.getByTestId('scene-place')).toHaveText('Chapter 1 · Scene 1');
  await win.getByLabel('Scene title').fill('The Salt Road');
  await win.getByLabel('Scene title').press('Enter');
  await expect(
    binderNav.getByRole('button', { name: 'Scene 1 · The Salt Road', exact: true }),
  ).toBeVisible();

  // The Format menu styles the selected paragraph and lays out the writing space
  // (click the paragraph's start: its middle can be a linked name, which selects the name)
  await editor
    .locator('p')
    .first()
    .click({ position: { x: 2, y: 8 } });
  await win.getByRole('button', { name: /^Format:/ }).click();
  await win.getByRole('menuitem', { name: /^Epigraph/ }).click();
  await expect(editor.locator('p[data-variant="epigraph"]')).toHaveCount(1);
  await win.getByRole('button', { name: /^Format:/ }).click();
  await win.getByRole('menuitem', { name: /^Standard manuscript/ }).click();
  await expect(win.locator('.ms-page')).toHaveAttribute('data-layout', 'manuscript');
  await expect(win.locator('.ms-page')).toHaveAttribute('data-width', 'full');
  await expect(win.getByTestId('save-state')).toHaveText(/Saved/, { timeout: 5000 });

  // Hover card and reference panel
  // Hover like a person: once the fonts have settled, and again if text reflowed under the
  // pointer before the card's short delay ran out.
  await win.evaluate(() => document.fonts.ready);
  await expect(async () => {
    await win.mouse.move(0, 0);
    await win.locator('.entity-detected').hover();
    await expect(win.getByRole('tooltip').getByText('Exiled tide-reader.')).toBeVisible({
      timeout: 1500,
    });
  }).toPass({ timeout: 10_000 });
  await expect(
    win.getByRole('complementary', { name: 'Reference panel' }).getByText('Ysolde Varr'),
  ).toBeVisible();

  // Appearances are indexed by the server
  const entries = await api(win, '/entries?type=character');
  const detail = await api(win, `/entries/${entries.entries[0].id}`);
  expect(detail.appearances[0].count).toBe(2);

  // Name highlighting: per-type color and switch, and single names switched off
  await win.mouse.move(0, 0);
  await win.getByRole('button', { name: 'Name highlighting' }).click();
  await win.getByRole('menuitem', { name: /Colors and exceptions/ }).click();
  const hl = win.getByRole('dialog', { name: 'Name highlighting' });
  await hl.getByLabel('Color for Characters').fill('#aa3344');
  await expect(win.locator('.manuscript-editor .entity-detected')).toHaveAttribute(
    'style',
    /--entity-color: #aa3344/,
  );
  await expect(win.locator('.manuscript-editor .entity-mention')).toHaveAttribute(
    'style',
    /--entity-color: #aa3344/,
  );
  const characterRow = hl.getByRole('listitem').filter({ hasText: 'Characters' });
  await characterRow.getByRole('checkbox', { name: 'Underline' }).click();
  await expect(characterRow.getByRole('checkbox', { name: 'Underline' })).not.toBeChecked();
  await expect(win.locator('.manuscript-editor .entity-detected')).toHaveCount(0);
  await characterRow.getByRole('checkbox', { name: 'Underline' }).click();
  await expect(characterRow.getByRole('checkbox', { name: 'Underline' })).toBeChecked();
  await expect(win.locator('.manuscript-editor .entity-detected')).toHaveCount(1);
  await win.keyboard.press('Escape');
  await expect(async () => {
    await win.mouse.move(0, 0);
    await win.locator('.entity-detected').hover();
    await win
      .getByRole('tooltip')
      .getByRole('button', { name: /Don.t underline/ })
      .click({
        timeout: 1500,
      });
  }).toPass({ timeout: 10_000 });
  await expect(win.locator('.manuscript-editor .entity-detected')).toHaveCount(0);
  await win.getByRole('button', { name: 'Name highlighting' }).click();
  await win.getByRole('menuitem', { name: /Colors and exceptions/ }).click();
  await hl.getByRole('button', { name: 'Underline again' }).click();
  await expect(win.locator('.manuscript-editor .entity-detected')).toHaveCount(1);
  await win.keyboard.press('Escape');

  // Right-clicking a misspelled word offers the dictionary's suggestions. A native menu can't
  // be clicked from a test, so capture the menu the app builds instead.
  const menuLabels = await app.evaluate(({ BrowserWindow, Menu }) => {
    const shown: string[][] = [];
    const popup = Menu.prototype.popup;
    Menu.prototype.popup = function (this: Electron.Menu) {
      shown.push(this.items.map((i) => i.label));
    };
    const wc = BrowserWindow.getAllWindows()[0]!.webContents;
    wc.emit('context-menu', {}, {
      misspelledWord: 'teh',
      dictionarySuggestions: ['the', 'tea'],
      isEditable: true,
      selectionText: '',
      editFlags: {
        canUndo: true,
        canRedo: false,
        canCut: false,
        canCopy: false,
        canPaste: true,
        canSelectAll: true,
      },
    } as unknown as Electron.ContextMenuParams);
    Menu.prototype.popup = popup;
    return shown[0] ?? [];
  });
  expect(menuLabels.slice(0, 3)).toEqual(['the', 'tea', 'Add to dictionary']);
  expect(menuLabels).toContain('Paste');

  // The binder and reference panel resize by dragging their inner edges, and remember it
  const binderBar = win.getByRole('navigation', { name: 'Manuscript' });
  const panelBar = win.getByRole('complementary', { name: 'Reference panel' });
  const widthOf = async (l: typeof binderBar) => (await l.boundingBox())!.width;
  const dragBy = async (handleName: string, dx: number) => {
    const box = (await win.getByRole('separator', { name: handleName }).boundingBox())!;
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await win.mouse.move(x, y);
    await win.mouse.down();
    await win.mouse.move(x + dx / 2, y, { steps: 4 });
    await win.mouse.move(x + dx, y, { steps: 4 });
    await win.mouse.up();
  };
  const binderStart = await widthOf(binderBar);
  await dragBy('Resize binder', 100);
  expect(Math.round(await widthOf(binderBar))).toBe(Math.round(binderStart + 100));
  await dragBy('Resize binder', 2000);
  expect(Math.round(await widthOf(binderBar))).toBe(480);
  const panelStart = await widthOf(panelBar);
  await dragBy('Resize reference panel', -80);
  expect(Math.round(await widthOf(panelBar))).toBe(Math.round(panelStart + 80));
  await win.getByRole('separator', { name: 'Resize reference panel' }).focus();
  await win.keyboard.press('ArrowRight');
  expect(Math.round(await widthOf(panelBar))).toBe(Math.round(panelStart + 64));
  const stored = await win.evaluate(() => JSON.parse(localStorage.getItem('wb.ui')!).state);
  expect(stored.binderWidth).toBe(480);
  expect(Math.round(stored.panelWidth)).toBe(Math.round(panelStart + 64));
  await win.getByRole('separator', { name: 'Resize binder' }).dblclick();
  await win.getByRole('separator', { name: 'Resize reference panel' }).dblclick();
  expect(Math.round(await widthOf(binderBar))).toBe(Math.round(binderStart));
  expect(Math.round(await widthOf(panelBar))).toBe(Math.round(panelStart));

  // About shows the installed version
  await win.getByRole('button', { name: 'About', exact: true }).click();
  const aboutDialog = win.getByRole('dialog', { name: 'About Mundus Scriptus' });
  await expect(aboutDialog).toContainText(
    JSON.parse(readFileSync(path.join(appDir, 'package.json'), 'utf8')).version,
  );
  await win.keyboard.press('Escape');

  // Goals in the status bar
  await expect(win.getByTestId('goal-status')).toContainText('Today: 10');

  // Appearance: switch to a dark preset
  await win.getByRole('button', { name: 'Appearance' }).click();
  await win.getByRole('button', { name: /Ember/ }).click();
  await win.getByRole('button', { name: 'Use for dark mode', exact: true }).click();
  await win.getByRole('radio', { name: 'Dark' }).click();
  await expect
    .poll(() =>
      win.evaluate(() =>
        getComputedStyle(document.documentElement).getPropertyValue('--wb-bg').trim(),
      ),
    )
    .toBe('#1c1714');

  // A magic system from an archetype
  await nav(win, 'Tools').click();
  await win.getByRole('button', { name: /Magic systems/ }).click();
  await win.getByRole('button', { name: 'Design a magic system' }).click();
  await win.getByRole('dialog').getByLabel('Name').fill('Tidewright');
  await win.getByRole('dialog').getByText('Elemental', { exact: true }).click();
  await win.getByRole('button', { name: 'Create magic system' }).click();
  await expect(win.getByText(/with 4 schools and 2 spells/)).toBeVisible();

  // A timeline event, dated before the era, linked to a character
  await nav(win, 'Tools').click();
  await nav(win, 'Tools').click();
  await win.getByRole('button', { name: /^Timelines/ }).click();
  await win.getByRole('button', { name: 'Add the first event' }).click();
  const panel = win.getByRole('complementary', { name: 'Event' });
  await panel.getByLabel('Event name').fill('Founding of Caer Linnet');
  await panel.getByLabel('Starts: year').fill('40');
  await panel.getByLabel('Starts: era').selectOption('before');
  await panel.getByRole('button', { name: 'Add to Who was there' }).click();
  await win.getByRole('option', { name: /Ysolde Varr/ }).click();
  await win.keyboard.press('Escape');
  await expect(panel.getByText('Saving…')).toBeHidden({ timeout: 5000 });
  await win.getByRole('radio', { name: 'List' }).click();
  await expect(win.getByRole('cell', { name: '40 BCE' })).toBeVisible();
  await win.getByRole('radio', { name: 'Timeline' }).click();
  await expect(win.getByRole('button', { name: /Founding of Caer Linnet, 40 BCE/ })).toBeVisible();

  // Economy: starting money for a fantasy world, and a priced trade good
  await nav(win, 'Tools').click();
  await win.getByRole('button', { name: /^Economy/ }).click();
  await expect(win.getByRole('textbox', { name: 'Item' }).first()).toHaveValue('Loaf of bread');
  const sections = win.getByRole('navigation', { name: 'Economy sections' });
  await sections.getByRole('button', { name: 'Trade goods' }).click();
  await win.getByRole('button', { name: 'New trade good' }).first().click();
  const side = win.getByRole('complementary', { name: 'Selected' });
  await side.getByLabel('Base price: amount').fill('4');
  await side.getByLabel('Base price: coin').selectOption('shilling');
  await expect(win.getByRole('cell', { name: '4 shillings' })).toBeVisible({ timeout: 5000 });

  // A government: a feudal court, with Ysolde on the throne
  await nav(win, 'Tools').click();
  await win.getByRole('button', { name: /^Governments/ }).click();
  await win.getByRole('button', { name: 'Create a government' }).click();
  await win.getByRole('dialog').getByLabel('Name', { exact: true }).fill('The Brine Court');
  await win.getByRole('button', { name: 'Create government' }).click();
  await win.getByRole('button', { name: /^Monarch/ }).click();
  await win
    .getByRole('complementary', { name: 'Office' })
    .getByRole('button', { name: 'Add a holder' })
    .click();
  await win.getByRole('option', { name: /Ysolde Varr/ }).click();
  await expect(win.getByRole('button', { name: /^Monarch\s*Ysolde Varr/ })).toBeVisible({
    timeout: 5000,
  });

  // A settlement: a town with a district and a market
  await nav(win, 'Tools').click();
  await win.getByRole('button', { name: /^Settlement builder/ }).click();
  await win.getByRole('button', { name: 'Build a settlement' }).click();
  await win.getByRole('dialog').getByLabel('Name', { exact: true }).fill('Caer Linnet');
  await win.getByRole('dialog').getByRole('button', { name: /^Town/ }).click();
  await win.getByRole('button', { name: 'Create settlement' }).click();
  await expect(win.getByText('Town of 3,500 people')).toBeVisible();
  const sectionsNav = win.getByRole('navigation', { name: 'Settlement sections' });
  await sectionsNav.getByRole('button', { name: 'Districts and places' }).click();
  await win.getByRole('button', { name: 'District', exact: true }).click();
  await win.getByRole('dialog').getByLabel('Name', { exact: true }).fill('The Drowned Quarter');
  await win.getByRole('button', { name: 'Add district' }).click();
  await expect(win.getByRole('button', { name: 'The Drowned Quarter' }).first()).toBeVisible();
  await sectionsNav.getByRole('button', { name: 'Services' }).click();
  await win.getByRole('button', { name: /^Market/ }).click();
  await expect(win.getByRole('button', { name: /^Market/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  );

  // Technology: an example tree, then a new invention that needs one of its technologies
  await nav(win, 'Tools').click();
  await win.getByRole('button', { name: /^Technology/ }).click();
  await win.getByRole('button', { name: 'Start from an example tree' }).click();
  await expect(win.locator('.react-flow__node').filter({ hasText: 'Steel' })).toBeVisible();
  await win.getByRole('button', { name: 'New technology' }).click();
  await win.getByRole('dialog').getByLabel('Name', { exact: true }).fill('Clockwork');
  await win.getByRole('button', { name: 'Create technology' }).click();
  const techPanel = win.getByRole('complementary', { name: 'Selected technology' });
  await techPanel.getByLabel('Add a prerequisite').selectOption({ label: 'Steel' });
  await expect(
    techPanel.getByRole('button', { name: 'Clockwork no longer needs Steel' }),
  ).toBeVisible();
  await expect(win.getByLabel('Technologies and what they need')).toContainText(
    'Clockwork needs Steel',
  );

  // Brainstorm: an idea board with a spark, a note that becomes a codex entry
  await nav(win, 'Tools').click();
  await nav(win, 'Tools').click();
  await win.getByRole('button', { name: /^Brainstorm/ }).click();
  await win.getByRole('button', { name: 'Start a board' }).click();
  await win.getByRole('button', { name: 'Create board' }).click();
  await win.getByRole('button', { name: 'Note', exact: true }).click();
  const note = win.getByRole('textbox', { name: 'Note' });
  await note.fill('Maren Varr\nYsolde’s lost sister, last seen on the salt road.');
  await note.blur();
  await win.getByRole('button', { name: /Make into/ }).click();
  await win.getByRole('menuitem', { name: /A codex entry/ }).click();
  await expect(win.getByRole('dialog').getByLabel('Name', { exact: true })).toHaveValue(
    'Maren Varr',
  );
  await win.getByRole('dialog').getByRole('button', { name: 'Create entry' }).click();
  await expect(win.getByRole('button', { name: 'In the codex' })).toBeVisible();
  await expect
    .poll(async () => {
      const all = await api(win, '/entries?type=character');
      return all.entries.find((e: { name: string }) => e.name === 'Maren Varr')?.summary;
    })
    .toBe('Ysolde’s lost sister, last seen on the salt road.');
  await win.getByRole('button', { name: 'Sparks' }).click();
  await expect(win.getByTestId('spark')).not.toBeEmpty();
  await win
    .getByRole('complementary', { name: 'Sparks' })
    .getByRole('button', { name: 'Keep as note' })
    .first()
    .click();
  await expect(win.getByRole('textbox', { name: 'Note' })).toHaveCount(2);
  await expect
    .poll(async () => (await api(win, '/brainstorm?kind=board')).brainstorms[0].data.nodes.length)
    .toBe(2);

  // Character workshop: the core, then an interview answer copied into the entry
  const bsTabs = win.getByRole('radiogroup', { name: 'Brainstorm' });
  await bsTabs.getByRole('radio', { name: 'Characters' }).click();
  await win.getByRole('button', { name: /Ysolde Varr/ }).click();
  await win
    .getByRole('textbox', { name: 'Want', exact: true })
    .fill('To read the tide that drowned her mother.');
  await win.getByRole('textbox', { name: 'Want', exact: true }).blur();
  // Want is the same text as the Codex "What they want"
  const ysolde = async () =>
    (await api(win, '/entries?type=character')).entries.find(
      (e: { name: string }) => e.name === 'Ysolde Varr',
    );
  await expect
    .poll(async () => (await ysolde())?.fields.wants)
    .toBe('To read the tide that drowned her mother.');
  await win.getByRole('radio', { name: /^Interview/ }).click();
  await win
    .getByRole('combobox', { name: 'Kind of question' })
    .selectOption({ label: 'Your past' });
  await win
    .getByRole('textbox', { name: 'Answer', exact: true })
    .fill('The sea keeps what it takes.');
  await win.getByRole('button', { name: 'Keep answer' }).click();
  await expect(win.getByText('The sea keeps what it takes.')).toBeVisible();
  // A "Your past" answer suggests Backstory, not one catch-all field
  await win.getByRole('button', { name: 'Add to entry…' }).click();
  await expect(win.getByRole('dialog').getByRole('combobox').first()).toHaveValue('backstory');
  await win.getByRole('dialog').getByRole('button', { name: 'Add to entry' }).click();
  await expect
    .poll(async () => (await ysolde())?.fields.backstory)
    .toContain('The sea keeps what it takes.');
  // Pinned answers show in the Codex entry
  await win.getByRole('button', { name: 'Pin answer' }).click();
  await win.getByRole('button', { name: 'Open in Codex' }).click();
  const interview = win.locator('details[aria-label="Interview"]');
  await interview.locator('summary').click();
  await expect(interview).toContainText('The sea keeps what it takes.');
  await nav(win, 'Tools').click();
  const card = win.getByRole('button', { name: /^Brainstorm/ });
  await expect(bsTabs.or(card).first()).toBeVisible();
  if (await card.isVisible()) await card.click();

  // Structure: attach a written chapter to a beat, make a new chapter from another
  await bsTabs.getByRole('radio', { name: 'Structure' }).click();
  await win.getByRole('button', { name: /^15 beats/ }).click();
  await win
    .getByRole('textbox', { name: 'Notes for Catalyst' })
    .fill('Ysolde finds the drowned bell.');
  await win.getByRole('textbox', { name: 'Notes for Catalyst' }).blur();
  await win
    .getByRole('combobox', { name: 'Attach a chapter to Opening image' })
    .selectOption({ index: 1 });
  const chip = win.getByTestId('attached-chapter').first();
  await expect(chip).toContainText('on target');
  await expect(chip).toContainText(/0–\d+%/);
  const catalyst = win.getByRole('listitem').filter({
    has: win.getByRole('textbox', { name: 'Notes for Catalyst' }),
  });
  await catalyst.getByRole('button', { name: 'New chapter from this beat' }).click();
  await expect
    .poll(async () => (await api(win, '/binder')).books[0].chapters.at(-1).title)
    .toBe('Catalyst');
  const planned = (await api(win, '/binder')).books[0].chapters.at(-1);
  expect(planned.scenes[0].synopsis).toBe('Ysolde finds the drowned bell.');
  // Beats that have chapters aren't offered again
  await win.getByRole('button', { name: /Make chapters for beats without one/ }).click();
  const make = win.getByRole('dialog');
  await expect(make.getByRole('checkbox', { name: 'Theme stated' })).toBeVisible();
  await expect(make.getByRole('checkbox', { name: 'Opening image' })).toHaveCount(0);
  await expect(make.getByRole('checkbox', { name: 'Catalyst' })).toHaveCount(0);
  await make.getByRole('button', { name: 'Cancel' }).click();

  // Scene planning beside the writing, written into the scene's synopsis
  await openWriting(win);
  await win
    .getByRole('radiogroup', { name: 'Side panel' })
    .getByRole('radio', { name: 'Plan' })
    .click();
  await win.getByRole('button', { name: 'Plan this scene' }).click();
  await win
    .getByRole('textbox', { name: 'Goal', exact: true })
    .fill('reach the salt road before dark');
  await win.getByRole('textbox', { name: 'Goal', exact: true }).blur();
  await win.getByRole('button', { name: 'Write synopsis' }).click();
  const replace = win.getByRole('button', { name: 'Replace synopsis' });
  if (await replace.isVisible({ timeout: 1000 }).catch(() => false)) await replace.click();
  await expect
    .poll(async () =>
      (await api(win, '/binder')).books[0].chapters
        .flatMap((c: { scenes: { synopsis: string }[] }) => c.scenes)
        .some((sc: { synopsis: string }) => sc.synopsis === 'Reach the salt road before dark.'),
    )
    .toBe(true);

  // Switching the tool off hides it, and the Plan tab with it
  await nav(win, 'Tools').click();
  await nav(win, 'Tools').click();
  await win.getByRole('checkbox', { name: 'Use Brainstorm in this world' }).click();
  await expect(
    win.getByRole('checkbox', { name: 'Use Brainstorm in this world' }),
  ).not.toBeChecked();
  await openWriting(win);
  await expect(win.getByRole('radio', { name: 'Plan' })).toHaveCount(0);
  await nav(win, 'Tools').click();
  await win.getByRole('checkbox', { name: 'Use Brainstorm in this world' }).click();
  await expect(win.getByRole('checkbox', { name: 'Use Brainstorm in this world' })).toBeChecked();

  // A map with a pin
  await nav(win, 'Maps').click();
  await win.getByRole('button', { name: 'Upload a map image' }).click();
  await win
    .locator('input[type=file]')
    .setInputFiles({ name: 'coast.png', mimeType: 'image/png', buffer: PNG });
  await win.getByRole('dialog').getByLabel('Name').fill('The Salt Coast');
  await win.getByRole('button', { name: 'Add map', exact: true }).click();
  await win.getByRole('button', { name: 'Add pin' }).click();
  const box = (await win.locator('.map-canvas').boundingBox())!;
  await win.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(
    win.getByRole('list', { name: 'Pins on this map' }).getByRole('listitem'),
  ).toHaveCount(1);

  // Exports: PDF through the desktop bridge, EPUB through the API
  const binder = await api(win, '/binder');
  const book = binder.books[0];
  const pdfPath = await win.evaluate(
    (bookId) =>
      (
        window as unknown as { wb: { desktop: { exportPdf: (o: object) => Promise<string> } } }
      ).wb.desktop.exportPdf({ bookId, title: 'Book one', query: 'size=6x9' }),
    book.id,
  );
  expect(pdfPath).toBe(env.WB_PDF_PATH);
  expect(readFileSync(pdfPath).subarray(0, 5).toString()).toBe('%PDF-');
  const epub = Buffer.from(await api(win, `/export/books/${book.id}/epub`, { raw: true }));
  expect(epub.subarray(30, 58).toString()).toBe('mimetypeapplication/epub+zip');
  const docx = Buffer.from(
    await api(win, `/export/books/${book.id}/docx?layout=manuscript`, { raw: true }),
  );
  expect(docx.subarray(0, 2).toString()).toBe('PK');

  // World archive round trip
  const archive = await api(win, '/export/world', { raw: true });
  const imported = await win.evaluate(async (bytes) => {
    const wb = (window as unknown as { wb: { apiBase: string; token: string } }).wb;
    const res = await fetch(`${wb.apiBase}/api/worlds/import`, {
      method: 'POST',
      headers: { authorization: `Bearer ${wb.token}`, 'content-type': 'application/zip' },
      body: new Uint8Array(bytes),
    });
    return res.json();
  }, archive);
  expect(imported.current.path).toMatch(/Hollowmere 2\.world$/);
  const copied = await api(win, '/entries');
  expect(copied.entries.map((e: { name: string }) => e.name)).toEqual(
    expect.arrayContaining(['Ysolde Varr', 'Tidewright', 'Pyromancy']),
  );
  await api(win, '/worlds/open', {
    method: 'POST',
    body: { path: path.join(env.WB_WORLDS_DIR!, 'Hollowmere.world') },
  });

  await app.close();

  // Restart: the last world and the theme come back
  const again = await launch();
  await expect(again.win.getByRole('button', { name: 'World menu' })).toContainText('Hollowmere');
  await expect
    .poll(() => again.win.evaluate(() => document.documentElement.dataset.theme))
    .toBe('dark');
  await expect
    .poll(() =>
      again.win.evaluate(() =>
        getComputedStyle(document.documentElement).getPropertyValue('--wb-bg').trim(),
      ),
    )
    .toBe('#1c1714');
  expect(existsSync(path.join(env.WB_WORLDS_DIR!, 'Hollowmere.world', 'world.sqlite'))).toBe(true);
  await again.app.close();
});
