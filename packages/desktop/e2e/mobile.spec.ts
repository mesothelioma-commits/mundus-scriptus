import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  _electron as electron,
  expect,
  test,
  type CDPSession,
  type ElectronApplication,
  type Page,
} from '@playwright/test';

/*
 * The app on phones, foldables and tablets: share it on the home network, open it from "another
 * device" (a plain browser window), make that window look and feel like each device (size,
 * touch, coarse pointer), and walk every area. Nothing may stick out past the screen's edge,
 * and the main controls must be on screen. Screenshots land in test-results/mobile.
 */

const appDir = path.resolve(fileURLToPath(new URL('.', import.meta.url)), '..');
const shots = path.join(appDir, 'test-results', 'mobile');

interface Device {
  name: string;
  width: number;
  height: number;
  /** A foldable reporting its hinge (vertical fold in the middle). */
  fold?: boolean;
  touch: boolean;
}

const DEVICES: Device[] = [
  { name: 'phone-tall', width: 360, height: 800, touch: true },
  { name: 'phone-big', width: 412, height: 915, touch: true },
  { name: 'fold-cover', width: 280, height: 653, touch: true },
  { name: 'phone-landscape', width: 800, height: 360, touch: true },
  { name: 'phone-landscape-big', width: 915, height: 412, touch: true },
  { name: 'fold-open', width: 690, height: 840, touch: true },
  { name: 'fold-open-hinge', width: 690, height: 840, touch: true, fold: true },
  { name: 'desktop', width: 1440, height: 900, touch: false },
];

/** Only some devices when WB_MOBILE_DEVICES is set (comma-separated names). */
const only = process.env.WB_MOBILE_DEVICES?.split(',').map((s) => s.trim());

type Json = Record<string, unknown>;

/** Call the API from the desktop window, which holds the local session token. */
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
      return res.json();
    },
    { apiPath, method, body },
  );
}

async function emulate(cdp: CDPSession, d: Device) {
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: d.width,
    height: d.height,
    deviceScaleFactor: d.touch ? 2 : 1,
    mobile: d.touch,
    screenOrientation:
      d.width > d.height
        ? { type: 'landscapePrimary', angle: 90 }
        : { type: 'portraitPrimary', angle: 0 },
    // A foldable's hinge, as DevTools' device mode reports it (Viewport Segments API).
    ...(d.fold
      ? {
          displayFeature: {
            orientation: 'vertical' as const,
            offset: Math.round(d.width / 2) - 6,
            maskLength: 12,
          },
        }
      : {}),
  });
  await cdp.send('Emulation.setTouchEmulationEnabled', {
    enabled: d.touch,
    maxTouchPoints: d.touch ? 5 : 1,
  });
  await cdp.send('Emulation.setEmulatedMedia', {
    features: [
      { name: 'pointer', value: d.touch ? 'coarse' : 'fine' },
      { name: 'hover', value: d.touch ? 'none' : 'hover' },
      { name: 'any-pointer', value: d.touch ? 'coarse' : 'fine' },
    ],
  });
}

/**
 * Elements that stick out past the screen's left or right edge where nobody can scroll to them.
 * Things inside a scrolling box, a map or a canvas are fine: those pan.
 */
function overflowing(page: Page) {
  return page.evaluate(() => {
    const vw = window.innerWidth;
    const out: string[] = [];
    const scrolls = (el: Element) => {
      const s = getComputedStyle(el);
      return /(auto|scroll)/.test(s.overflowX);
    };
    const canvas = (el: Element) =>
      el.closest('.leaflet-container, .react-flow, [data-pan-zoom], [data-scroll-x]') !== null;
    const describe = (el: Element) => {
      const id = el.id ? `#${el.id}` : '';
      const cls =
        typeof el.className === 'string'
          ? `.${el.className.trim().split(/\s+/).slice(0, 6).join('.')}`
          : '';
      const label = el.getAttribute('aria-label') ?? (el.textContent ?? '').trim().slice(0, 40);
      const r = el.getBoundingClientRect();
      return `${el.tagName.toLowerCase()}${id}${cls} "${label}" [${Math.round(r.left)}..${Math.round(r.right)}]`;
    };
    for (const el of document.body.querySelectorAll('*')) {
      const r = el.getBoundingClientRect();
      // A whole page or pane that scrolls sideways (a tab strip or a wide table may, on purpose).
      const cs = getComputedStyle(el);
      if (
        /(auto|scroll)/.test(cs.overflowY) &&
        /(auto|scroll)/.test(cs.overflowX) &&
        el.clientWidth >= vw * 0.6 &&
        el.clientHeight >= window.innerHeight * 0.3 &&
        el.scrollWidth > el.clientWidth + 1 &&
        !el.closest('[data-scroll-x], [data-pan-zoom]')
      ) {
        // Name the innermost things that stick out, to know what to fix.
        const edge = el.getBoundingClientRect().left + el.clientWidth + 1;
        const culprits = [...el.querySelectorAll('*')]
          .filter((c) => c.getBoundingClientRect().right > edge && c.children.length === 0)
          .slice(0, 3)
          .map(describe);
        out.push(
          `${describe(el)} scrolls sideways (${el.scrollWidth} > ${el.clientWidth}): ${culprits.join(' | ')}`,
        );
      }
      if (r.width === 0 || r.height === 0) continue;
      if (r.right <= vw + 1 && r.left >= -1) continue;
      const style = getComputedStyle(el);
      if (style.visibility === 'hidden' || style.display === 'none') continue;
      if (el.closest('[aria-hidden="true"], .sr-only')) continue;
      if (canvas(el)) continue;
      // Inside something that scrolls sideways: reachable.
      let p = el.parentElement;
      let reachable = false;
      while (p && p !== document.body) {
        if (scrolls(p)) {
          reachable = true;
          break;
        }
        p = p.parentElement;
      }
      if (reachable) continue;
      // Report the outermost offender only.
      const parent = el.parentElement;
      if (parent) {
        const pr = parent.getBoundingClientRect();
        if ((pr.right > vw + 1 || pr.left < -1) && !canvas(parent)) continue;
      }
      out.push(describe(el));
    }
    return out;
  });
}

async function check(page: Page, device: Device, area: string) {
  await page.waitForTimeout(350);
  // Through DevTools: Playwright's own screenshot would reset the emulated hinge.
  const { data } = await cdp(page).send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(path.join(shots, `${device.name}--${area}.png`), Buffer.from(data, 'base64'));
  if (device.fold) {
    const fold = await page.evaluate(() =>
      document.querySelector('[data-layout]')?.getAttribute('data-fold'),
    );
    expect
      .soft(fold, `${device.name} / ${area}: the hinge is known`)
      .toBe(`${device.width / 2 - 6}-${device.width / 2 + 6}`);
  }
  const bad = await overflowing(page);
  expect.soft(bad, `${device.name} / ${area}: elements past the screen edge`).toEqual([]);
}

const sessions = new WeakMap<Page, CDPSession>();
const cdp = (page: Page) => sessions.get(page)!;

const mainNav = (page: Page) => page.getByRole('navigation', { name: 'Main' });
const go = (page: Page, name: string) =>
  mainNav(page).getByRole('button', { name, exact: true }).click();

async function closeOverlays(page: Page) {
  for (let i = 0; i < 3; i++) {
    if ((await page.getByRole('dialog').count()) === 0) break;
    await page.keyboard.press('Escape');
    await page.waitForTimeout(150);
  }
}

test('the app on phones, foldables and tablets', async () => {
  test.setTimeout(600_000);
  mkdirSync(shots, { recursive: true });
  const tmp = mkdtempSync(path.join(tmpdir(), 'wb-mobile-'));
  const env = {
    ...(process.env as Record<string, string>),
    WB_DATA_DIR: path.join(tmp, 'data'),
    WB_WORLDS_DIR: path.join(tmp, 'worlds'),
  };
  const port = 41_000 + Math.floor(Math.random() * 9000);
  const exe = process.env.WB_E2E_EXE;
  let app: ElectronApplication | undefined;
  try {
    app = await electron.launch(exe ? { executablePath: exe, env } : { args: [appDir], env });
    const win = await app.firstWindow();
    await win.setViewportSize({ width: 1440, height: 900 });
    await win.getByLabel('World name').fill('Hollowmere');
    await win.getByText('Fantasy', { exact: true }).click();
    await win.getByRole('button', { name: 'Create world' }).click();
    await expect(mainNav(win)).toBeVisible();

    // Something to look at.
    for (const [type, name, summary] of [
      ['character', 'Ysolde Varr', 'Exiled tide-reader with a long memory and a short temper.'],
      ['character', 'Corin Ashdown', 'Harbourmaster of Hollowmere.'],
      ['location', 'The Salt Road', 'The causeway across the marsh, drowned twice a day.'],
    ] as const) {
      await api(win, '/entries', 'POST', { type, name, summary });
    }

    // Share on the home network.
    await go(win, 'Network');
    await win.getByRole('textbox', { name: 'Password', exact: true }).fill('correct horse');
    await win.getByLabel('Type it again').fill('correct horse');
    await win.getByRole('button', { name: 'Set password' }).click();
    await win.getByLabel('Port').fill(String(port));
    await win.getByRole('button', { name: 'Use this port' }).click();
    await win.getByRole('radio', { name: /Home network/ }).click();
    await expect(win.getByText('Shared', { exact: true }).first()).toBeVisible();

    const opened = app.waitForEvent('window');
    await app.evaluate(({ BrowserWindow }, url) => {
      const w = new BrowserWindow({
        width: 1440,
        height: 900,
        webPreferences: { partition: 'mobile-device', sandbox: true, contextIsolation: true },
      });
      void w.loadURL(url);
    }, `http://127.0.0.1:${port}/`);
    const page = await opened;
    const session = await page.context().newCDPSession(page);
    sessions.set(page, session);

    await page.getByLabel('Password').fill('correct horse');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('button', { name: 'World menu' }).first()).toBeVisible();

    for (const device of DEVICES) {
      if (only && !only.includes(device.name)) continue;
      await emulate(session, device);
      // On a real foldable, opening it resizes the window; here the hinge appears without one.
      await page.evaluate(() => window.dispatchEvent(new Event('resize')));
      await page.waitForTimeout(300);
      await closeOverlays(page);

      // Manuscript: the shelf, then writing.
      await go(page, 'Manuscript');
      const shelf = page.getByRole('button', { name: 'Open Book one' });
      if (await page.locator('.manuscript-editor').isVisible()) await go(page, 'Manuscript');
      await expect(shelf).toBeVisible();
      await check(page, device, 'manuscript-shelf');
      await shelf.click();
      await expect(page.locator('.manuscript-editor')).toBeVisible();
      await check(page, device, 'manuscript-editor');
      // The editor's main action: typing.
      await expect(page.locator('.manuscript-editor')).toBeInViewport();
      if (device.width < 1024) {
        // The binder slides in, and picking a scene closes it again.
        await page.getByRole('button', { name: 'Binder: chapters and scenes' }).click();
        const drawer = page.getByRole('dialog', { name: 'Binder' });
        await expect(drawer).toBeVisible();
        await drawer.getByRole('button', { name: /^Scene 1/ }).click();
        await expect(drawer).toBeHidden();
      }

      // Codex: the list, then an entry.
      await go(page, 'Codex');
      await check(page, device, 'codex');
      await page.getByText('Ysolde Varr', { exact: true }).first().click();
      await expect(page.getByRole('article', { name: 'Ysolde Varr' })).toBeVisible();
      await check(page, device, 'codex-entry');
      await closeOverlays(page);
      await go(page, 'Codex');

      // Tools: the index and each tool.
      await go(page, 'Tools');
      await check(page, device, 'tools');
      for (const tool of [
        'Magic systems',
        'Timelines',
        'Economy',
        'Governments',
        'Settlement builder',
        'Technology',
        'Factions',
        'Family trees',
        'Brainstorm',
      ]) {
        await page
          .getByRole('button', { name: new RegExp(`^${tool}`) })
          .first()
          .click();
        await page.waitForTimeout(400);
        const slug = `tool-${tool.toLowerCase().replace(/\s+/g, '-')}`;
        await check(page, device, slug);
        // Make something in an empty tool, to see its editing views too.
        const first = page.getByRole('button', { name: /^(Add the first|Create the first|Start)/ });
        if (
          await first
            .first()
            .isVisible()
            .catch(() => false)
        ) {
          await first.first().click();
          await page.waitForTimeout(500);
          await check(page, device, `${slug}-added`);
          await closeOverlays(page);
        }
        await closeOverlays(page);
        await go(page, 'Tools');
      }

      await go(page, 'Maps');
      await check(page, device, 'maps');

      // Appearance sits under More on phones.
      if (device.width < 640) {
        await go(page, 'More');
        await check(page, device, 'more');
        // The phone's Back closes the sheet, and the app stays open.
        await page.evaluate(() => history.back());
        await expect(page.getByRole('dialog', { name: 'More' })).toBeHidden();
        await expect(mainNav(page)).toBeVisible();
        await go(page, 'More');
        await page.getByRole('dialog').getByRole('button', { name: 'Appearance' }).click();
      } else {
        await go(page, 'Appearance');
      }
      await check(page, device, 'appearance');

      // A dialog: rename the world.
      await page.getByRole('button', { name: 'World menu' }).first().click();
      await page.getByRole('menuitem', { name: 'Rename world' }).click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await check(page, device, 'dialog');
      await closeOverlays(page);
    }
  } finally {
    await app?.close();
    try {
      rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
    } catch {
      // Windows may still hold Electron cache files.
    }
  }
});
