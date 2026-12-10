import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { createServer as createNetServer, type AddressInfo } from 'node:net';
import path from 'node:path';
import { app, BrowserWindow, dialog, ipcMain, Menu, session, shell } from 'electron';
import { carryOverAppData, moveWorldsFolder } from '@wb/core';
import { createServer, type App } from '@wb/server';

const devServerUrl = process.env.WB_DEV_SERVER_URL;
let server: App | undefined;

const APP_TITLE = 'Mundus Scriptus';
app.setName(APP_TITLE);

const isLinux = process.platform === 'linux';
// On Wayland desktops without server-side decorations (GNOME), draw the window's own title bar.
if (isLinux) app.commandLine.appendSwitch('enable-features', 'WaylandWindowDecorations');

// Tests run with their own data folder. Electron's own profile (browser storage, and the
// single-instance lock, which is keyed on it) must move too, or a test would share storage
// with the real app and quit at launch whenever the app is already open.
if (process.env.WB_DATA_DIR) {
  app.setPath('userData', path.join(process.env.WB_DATA_DIR, 'electron'));
} else {
  // The app was called Worldbuilder (data in %APPDATA%\@wb\desktop). Use a folder named for
  // the app, and bring the old settings and browser storage across the first time. The old
  // folder is left as it was.
  const userData = path.join(app.getPath('appData'), APP_TITLE);
  app.setPath('userData', userData);
  try {
    carryOverAppData(path.join(app.getPath('appData'), '@wb', 'desktop'), userData);
  } catch (err) {
    console.error('Could not bring settings over from Worldbuilder', err);
  }
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
}

/** Tests point these at temp folders so they never touch real settings or worlds. */
const dataDir = () => process.env.WB_DATA_DIR ?? app.getPath('userData');

/**
 * New worlds go in Documents\Mundus Scriptus. A Worldbuilder user's Documents\Worldbuilder is
 * renamed to it once (worlds remembered there are pointed at the new place); if it can't be
 * renamed yet, the old folder stays in use and it is tried again next launch.
 */
let worldsFolder: string | undefined;
const worldsDir = () => {
  if (process.env.WB_WORLDS_DIR) return process.env.WB_WORLDS_DIR;
  if (!worldsFolder) {
    const docs = app.getPath('documents');
    const target = path.join(docs, APP_TITLE);
    try {
      worldsFolder = moveWorldsFolder(path.join(docs, 'Worldbuilder'), target, dataDir());
    } catch (err) {
      console.error('Could not move the worlds folder', err);
      worldsFolder = target;
    }
  }
  return worldsFolder;
};

/**
 * The page's own storage (open scene, pinned entries, panel layout) belongs to its address, so
 * the app listens on the same local port every launch; with a random port that storage would
 * start empty each time. If another program holds the port, any free port still works.
 */
const PREFERRED_PORT = Number(process.env.WB_PORT) || 47_821;

function portIsFree(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const probe = createNetServer()
      .once('error', () => resolve(false))
      .once('listening', () => probe.close(() => resolve(true)))
      .listen(port, '127.0.0.1');
  });
}

async function startServer() {
  const token = randomBytes(32).toString('hex');
  const builtUi = path.join(__dirname, 'ui');
  server = await createServer({
    token,
    dataDir: dataDir(),
    worldsDir: worldsDir(),
    reopenLastWorld: true,
    uiDir: devServerUrl ? undefined : builtUi,
    // Other devices get the built pages even in development (after a `pnpm build`).
    remoteUiDir: existsSync(builtUi) ? builtUi : undefined,
    devOrigins: devServerUrl ? [new URL(devServerUrl).origin] : undefined,
    // Network sharing stays as it was left (Offline unless turned on in Network settings).
    restoreHosting: true,
  });
  const port = (await portIsFree(PREFERRED_PORT)) ? PREFERRED_PORT : 0;
  try {
    await server.listen({ host: '127.0.0.1', port });
  } catch (err) {
    // Taken between the check and now: fall back to any free port.
    if (port === 0) throw err;
    await server.listen({ host: '127.0.0.1', port: 0 });
  }
  const address = server.server.address() as AddressInfo;
  return { apiBase: `http://127.0.0.1:${address.port}`, token };
}

const secureWebPreferences = (): Electron.WebPreferences => ({
  preload: path.join(__dirname, 'preload.cjs'),
  contextIsolation: true,
  sandbox: true,
  nodeIntegration: false,
});

function createWindow(appUrl: string) {
  const win = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 400,
    minHeight: 500,
    title: APP_TITLE,
    show: false,
    autoHideMenuBar: true,
    // Windows takes the icon from the .exe; Linux needs it given (the .tar.gz has no desktop file).
    ...(isLinux && app.isPackaged ? { icon: path.join(process.resourcesPath, 'icon.png') } : {}),
    webPreferences: { ...secureWebPreferences(), spellcheck: true },
  });

  const appOrigin = new URL(appUrl).origin;
  // Links to the outside world open in the user's browser, never inside the app.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) void shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event, url) => {
    if (new URL(url).origin !== appOrigin) event.preventDefault();
  });

  win.webContents.on('context-menu', (_event, params) => showEditMenu(win, params));

  win.once('ready-to-show', () => win.show());
  void win.loadURL(appUrl);
  return win;
}

/**
 * Electron shows no right-click menu of its own, so spelling suggestions and the usual
 * editing commands are offered here. The page's own menus (codex cards, the binder) stop the
 * event first, so this only appears where the page has none.
 */
function showEditMenu(win: BrowserWindow, params: Electron.ContextMenuParams) {
  const items: Electron.MenuItemConstructorOptions[] = [];
  const contents = win.webContents;

  if (params.misspelledWord) {
    for (const suggestion of params.dictionarySuggestions.slice(0, 6)) {
      items.push({ label: suggestion, click: () => contents.replaceMisspelling(suggestion) });
    }
    if (params.dictionarySuggestions.length === 0)
      items.push({ label: 'No spelling suggestions', enabled: false });
    items.push(
      {
        label: 'Add to dictionary',
        click: () => contents.session.addWordToSpellCheckerDictionary(params.misspelledWord),
      },
      { type: 'separator' },
    );
  }

  const { editFlags } = params;
  if (params.isEditable) {
    items.push(
      { role: 'undo', enabled: editFlags.canUndo },
      { role: 'redo', enabled: editFlags.canRedo },
      { type: 'separator' },
      { role: 'cut', enabled: editFlags.canCut },
      { role: 'copy', enabled: editFlags.canCopy },
      { role: 'paste', enabled: editFlags.canPaste },
      { type: 'separator' },
      { role: 'selectAll', enabled: editFlags.canSelectAll },
    );
  } else if (params.selectionText.trim()) {
    items.push({ role: 'copy', enabled: editFlags.canCopy });
  }

  if (items.length > 0) Menu.buildFromTemplate(items).popup({ window: win });
}

/**
 * Windows and macOS spellcheck with the system's own spellchecker. On Linux, Chromium uses
 * Hunspell and would download its dictionaries from Google; the app never goes online, so it
 * serves the dictionaries it ships (packages/ui/public/dictionaries) from its own address.
 * Chromium asks for lowercase file names (en-us-10-2.bdic), and Linux file names are
 * case-sensitive.
 */
const BRITISH_REGIONS = /^en-(GB|IE|AU|NZ|ZA|IN)\b/i;

function useBundledDictionaries(appUrl: string) {
  const ses = session.defaultSession;
  ses.setSpellCheckerDictionaryDownloadURL(new URL('dictionaries/', appUrl).href);
  // Only the bundled languages: any other would be asked of the app's server and not found.
  const british = app.getPreferredSystemLanguages().some((l) => BRITISH_REGIONS.test(l));
  ses.setSpellCheckerLanguages([british ? 'en-GB' : 'en-US']);
}

/** A file name without characters Windows forbids. */
function safeFileName(name: string, fallback: string) {
  // eslint-disable-next-line no-control-regex
  return name.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '').trim() || fallback;
}

app.on('second-instance', () => {
  const win = BrowserWindow.getAllWindows()[0];
  if (win) {
    if (win.isMinimized()) win.restore();
    win.focus();
  }
});

app.whenReady().then(async () => {
  const config = await startServer();
  const appUrl = devServerUrl ?? `${config.apiBase}/`;
  const appOrigin = new URL(appUrl).origin;
  const fromApp = (event: Electron.IpcMainEvent | Electron.IpcMainInvokeEvent) => {
    const url = event.senderFrame?.url;
    return !!url && new URL(url).origin === appOrigin;
  };

  // Hand the API address and session token only to our own page, with the version for About.
  ipcMain.on('wb:config', (event) => {
    event.returnValue = fromApp(event)
      ? {
          ...config,
          about: {
            version: app.getVersion(),
            electron: process.versions.electron,
            chrome: process.versions.chrome,
            node: process.versions.node,
            dataDir: dataDir(),
            worldsDir: worldsDir(),
          },
        }
      : null;
  });

  ipcMain.handle(
    'wb:pick-folder',
    async (event, opts: { title?: string; defaultPath?: string } = {}) => {
      if (!fromApp(event)) return null;
      const win = BrowserWindow.fromWebContents(event.sender);
      const options: Electron.OpenDialogOptions = {
        title: opts.title ?? 'Choose a folder',
        defaultPath: opts.defaultPath ?? worldsDir(),
        properties: ['openDirectory', 'createDirectory'],
      };
      const res = win
        ? await dialog.showOpenDialog(win, options)
        : await dialog.showOpenDialog(options);
      return res.canceled ? null : (res.filePaths[0] ?? null);
    },
  );

  // PDF export: render the book with the app's own print page in a hidden window, then print it.
  const printWaiters = new Map<number, () => void>();
  ipcMain.on('wb:print-ready', (event) => {
    if (fromApp(event)) printWaiters.get(event.sender.id)?.();
  });

  ipcMain.handle(
    'wb:export-pdf',
    async (event, opts: { bookId: string; title: string; query: string }) => {
      if (!fromApp(event) || typeof opts?.bookId !== 'string') return null;
      const parent = BrowserWindow.fromWebContents(event.sender);
      const defaultPath = path.join(
        app.getPath('documents'),
        `${safeFileName(String(opts.title ?? ''), 'Book')}.pdf`,
      );
      const saveOptions: Electron.SaveDialogOptions = {
        title: 'Save PDF',
        defaultPath,
        filters: [{ name: 'PDF', extensions: ['pdf'] }],
      };
      const target = process.env.WB_PDF_PATH; // tests skip the dialog
      const save = target
        ? { canceled: false, filePath: target }
        : parent
          ? await dialog.showSaveDialog(parent, saveOptions)
          : await dialog.showSaveDialog(saveOptions);
      if (save.canceled || !save.filePath) return null;

      const printer = new BrowserWindow({ show: false, webPreferences: secureWebPreferences() });
      try {
        const ready = new Promise<void>((resolve, reject) => {
          const timer = setTimeout(
            () => reject(new Error('The book took too long to lay out')),
            60_000,
          );
          printWaiters.set(printer.webContents.id, () => {
            clearTimeout(timer);
            resolve();
          });
        });
        const query = new URLSearchParams(String(opts.query ?? ''));
        query.set('book', opts.bookId);
        await printer.loadURL(`${appUrl.replace(/\/$/, '')}/print?${query.toString()}`);
        await ready;
        const pdf = await printer.webContents.printToPDF({
          preferCSSPageSize: true,
          printBackground: false,
        });
        await writeFile(save.filePath, pdf);
        return save.filePath;
      } finally {
        printWaiters.delete(printer.webContents.id);
        printer.destroy();
      }
    },
  );

  ipcMain.handle('wb:reveal', (event, target: string) => {
    if (fromApp(event) && typeof target === 'string') shell.showItemInFolder(target);
  });

  if (isLinux) useBundledDictionaries(appUrl);
  createWindow(appUrl);

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow(appUrl);
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('will-quit', () => {
  void server?.close();
});
