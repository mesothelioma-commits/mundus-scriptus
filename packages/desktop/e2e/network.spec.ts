import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { _electron as electron, expect, test, type Page } from '@playwright/test';

const appDir = path.resolve(fileURLToPath(new URL('.', import.meta.url)), '..');
const nav = (win: Page, name: string) =>
  win.getByRole('navigation', { name: 'Main' }).getByRole('button', { name, exact: true });

/** The Network button, whose name also carries the "Shared" chip while sharing. */
const networkNav = (win: Page) =>
  win.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: /^Network/ });

async function openWriting(win: Page) {
  await nav(win, 'Manuscript').click();
  const shelf = win.getByRole('button', { name: 'Open Book one' });
  await expect(win.locator('.manuscript-editor').or(shelf)).toBeVisible();
  if (await shelf.isVisible()) await shelf.click();
  await expect(win.locator('.manuscript-editor')).toBeVisible();
}

// Share on the home network, use the app from "another device" (a browser window with no
// desktop bridge and its own cookies), and see the two keep each other's work safe.
test('sharing the app on the network', async () => {
  test.setTimeout(180_000);
  const tmp = mkdtempSync(path.join(tmpdir(), 'wb-net-'));
  const env = {
    ...(process.env as Record<string, string>),
    WB_DATA_DIR: path.join(tmp, 'data'),
    WB_WORLDS_DIR: path.join(tmp, 'worlds'),
  };
  const port = 41_000 + Math.floor(Math.random() * 9000);
  const exe = process.env.WB_E2E_EXE;
  const app = await electron.launch(exe ? { executablePath: exe, env } : { args: [appDir], env });
  try {
    const win = await app.firstWindow();
    await win.setViewportSize({ width: 1440, height: 900 });
    await win.getByLabel('World name').fill('Shared Sea');
    await win.getByText('Blank', { exact: true }).click();
    await win.getByRole('button', { name: 'Create world' }).click();
    await openWriting(win);
    await win.locator('.manuscript-editor').click();
    await win.keyboard.type('The tide came in.');
    await expect(win.getByText('Saved', { exact: true })).toBeVisible();

    // Network settings: Offline until a password is set.
    await nav(win, 'Network').click();
    await expect(win.getByRole('radio', { name: /Home network/ })).toBeDisabled();
    await win.getByRole('textbox', { name: 'Password', exact: true }).fill('correct horse');
    await win.getByLabel('Type it again').fill('correct horse');
    await win.getByRole('button', { name: 'Set password' }).click();
    await win.getByLabel('Port').fill(String(port));
    await win.getByRole('button', { name: 'Use this port' }).click();
    await win.getByRole('radio', { name: /Home network/ }).click();
    await expect(win.getByText('Shared', { exact: true }).first()).toBeVisible();
    await expect(win.getByRole('img', { name: /QR code/ })).toBeVisible();
    await expect(nav(win, 'Network Shared')).toBeVisible();

    // "Another device": a plain browser window, signed out.
    const opened = app.waitForEvent('window');
    await app.evaluate(({ BrowserWindow }, url) => {
      const w = new BrowserWindow({
        width: 1400,
        height: 900,
        webPreferences: { partition: 'other-device', sandbox: true, contextIsolation: true },
      });
      void w.loadURL(url);
    }, `http://127.0.0.1:${port}/`);
    const phone = await opened;
    await expect(phone.getByRole('button', { name: 'Sign in' })).toBeVisible();
    await phone.getByLabel('Password').fill('wrong password');
    await phone.getByRole('button', { name: 'Sign in' }).click();
    await expect(phone.getByRole('alert')).toHaveText('Wrong password');
    await phone.getByLabel('Password').fill('correct horse');
    await phone.getByRole('button', { name: 'Sign in' }).click();

    // It is in the same world, without any of this computer's folders.
    await expect(phone.getByRole('button', { name: 'World menu' })).toContainText('Shared Sea');
    await expect(nav(phone, 'Network')).toHaveCount(0);
    await expect(nav(phone, 'Sign out')).toBeVisible();

    // The desktop lists it as a signed-in device.
    await expect(win.getByRole('button', { name: /Sign out .* on / })).toBeVisible({
      timeout: 10_000,
    });

    // A change on the other device shows up here without reloading.
    await phone.getByRole('button', { name: 'World menu' }).click();
    await phone.getByRole('menuitem', { name: 'Rename world' }).click();
    await phone.getByRole('dialog').getByLabel('Name').fill('Shared Ocean');
    await phone.getByRole('dialog').getByRole('button', { name: 'Rename' }).click();
    await expect(win.getByRole('button', { name: 'World menu' })).toContainText('Shared Ocean', {
      timeout: 10_000,
    });

    // Both open the same scene. The desktop saves first; the other device's save, on top of
    // the old text, is stopped and asks which version to keep.
    await openWriting(win);
    await openWriting(phone);
    await win.locator('.manuscript-editor').click();
    await win.keyboard.press('End');
    const desktopSave = win.waitForResponse(
      (r) => r.url().includes('/api/scenes/') && r.request().method() === 'PATCH',
    );
    await win.keyboard.type(' Written on the computer.');
    expect((await desktopSave).status()).toBe(200);
    await phone.locator('.manuscript-editor').click();
    await phone.keyboard.press('End');
    await phone.keyboard.type(' Written on the phone.');
    const conflict = phone.getByRole('dialog', {
      name: 'This scene was changed on another device',
    });
    await expect(conflict).toBeVisible({ timeout: 10_000 });
    // Typing on while it is up must not press one of its buttons.
    await phone.keyboard.type(' More words.');
    await expect(conflict).toBeVisible();
    await conflict.getByRole('button', { name: 'Keep my version' }).click();
    await expect(conflict).toBeHidden();
    await expect(phone.getByText(/Kept your version/)).toBeVisible();
    // This device's text stays; the computer's is in a backup draft.
    await expect(phone.locator('.manuscript-editor')).not.toContainText('Written on the computer');

    // The computer's next save is now on top of old text too. Taking the other version shows it,
    // and keeps the computer's as a draft.
    await win.locator('.manuscript-editor').click();
    await win.keyboard.press('End');
    await win.keyboard.type('!');
    const desktopConflict = win.getByRole('dialog', {
      name: 'This scene was changed on another device',
    });
    await expect(desktopConflict).toBeVisible({ timeout: 10_000 });
    await desktopConflict.getByRole('button', { name: 'Use the other version' }).click();
    await expect(desktopConflict).toBeHidden();
    await expect(win.getByText(/Showing the other device’s version/)).toBeVisible();
    await expect(win.locator('.manuscript-editor')).not.toContainText('Written on the computer');
    await win.getByRole('button', { name: /^Drafts of Book one/ }).click();
    await win.getByRole('menuitem', { name: /Browse saved drafts/ }).click();
    await expect(
      win
        .getByRole('dialog')
        .getByText(/^Before copying back/)
        .first(),
    ).toBeVisible();
    await win.keyboard.press('Escape');

    // Back to Offline: the other device can no longer reach the app.
    await networkNav(win).click();
    await win.getByRole('radio', { name: /Offline/ }).click();
    await expect(nav(win, 'Network')).toBeVisible();
    await expect
      .poll(() =>
        phone.evaluate(() =>
          fetch('/api/session').then(
            () => 'reachable',
            () => 'unreachable',
          ),
        ),
      )
      .toBe('unreachable');
  } finally {
    await app.close();
    try {
      rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
    } catch {
      // Windows may still hold Electron cache files.
    }
  }
});
