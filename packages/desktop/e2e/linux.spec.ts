import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { _electron as electron, expect, test } from '@playwright/test';

const appDir = path.resolve(fileURLToPath(new URL('.', import.meta.url)), '..');

// On Linux, Chromium would fetch Hunspell dictionaries from Google; the app serves its own.
test('spellcheck uses the bundled dictionaries on Linux', async () => {
  test.skip(process.platform !== 'linux', 'Windows uses the system spellchecker');
  test.setTimeout(90_000);
  const tmp = mkdtempSync(path.join(tmpdir(), 'ms-linux-'));
  const exe = process.env.WB_E2E_EXE;
  const env = {
    ...(process.env as Record<string, string>),
    WB_DATA_DIR: path.join(tmp, 'data'),
    WB_WORLDS_DIR: path.join(tmp, 'worlds'),
  };
  const app = await electron.launch(exe ? { executablePath: exe, env } : { args: [appDir], env });
  try {
    const win = await app.firstWindow();
    await win.getByLabel('World name').fill('Spelling');
    await win.getByText('Blank', { exact: true }).click();
    await win.getByRole('button', { name: 'Create world' }).click();
    await win
      .getByRole('navigation', { name: 'Main' })
      .getByRole('button', { name: 'Manuscript', exact: true })
      .click();
    const shelf = win.getByRole('button', { name: 'Open Book one' });
    await expect(win.locator('.manuscript-editor').or(shelf)).toBeVisible();
    if (await shelf.isVisible()) await shelf.click();

    // The dictionary comes from the app (Chromium keeps a copy in the profile). Text typed
    // before it has loaded is not checked, so wait for it.
    const profile = path.join(tmp, 'data', 'electron', 'Dictionaries');
    await expect
      .poll(() =>
        (existsSync(profile) ? readdirSync(profile) : []).some((f) =>
          /^en-(us|gb)-\d+-\d+\.bdic$/i.test(f),
        ),
      )
      .toBe(true);
    await win.waitForTimeout(500); // and for Chromium to load the file it saved

    // Record what the right-click menu would be told. The native menu itself is left out: it
    // would hold the pointer and swallow the next right-click.
    await app.evaluate(({ BrowserWindow }) => {
      const g = globalThis as unknown as { spell?: unknown };
      const contents = BrowserWindow.getAllWindows()[0]!.webContents;
      contents.removeAllListeners('context-menu');
      contents.on('context-menu', (_e, p) => {
        g.spell = { word: p.misspelledWord, suggestions: p.dictionarySuggestions };
      });
    });
    await win.locator('.manuscript-editor').click();
    await win.keyboard.type('The harbour was wonderfull ');
    await win.waitForTimeout(2000); // Chromium marks misspellings a moment after typing stops

    /** The middle of the misspelled word on screen, so the right-click lands on it. */
    const wordCentre = () =>
      win.evaluate(() => {
        const walker = document.createTreeWalker(
          document.querySelector('.manuscript-editor')!,
          NodeFilter.SHOW_TEXT,
        );
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
          const at = n.textContent!.indexOf('wonderfull');
          if (at < 0) continue;
          const range = document.createRange();
          range.setStart(n, at);
          range.setEnd(n, at + 'wonderfull'.length);
          const r = range.getBoundingClientRect();
          return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
        }
        throw new Error('word not found');
      });

    await expect
      .poll(
        async () => {
          const { x, y } = await wordCentre();
          await win.mouse.click(x, y, { button: 'right' });
          return app.evaluate(() => (globalThis as unknown as { spell?: unknown }).spell);
        },
        { timeout: 30_000 },
      )
      .toMatchObject({ word: 'wonderfull', suggestions: expect.arrayContaining(['wonderful']) });
  } finally {
    await app.close();
    rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
  }
});
