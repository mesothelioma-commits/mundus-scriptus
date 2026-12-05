import { cpSync, existsSync, mkdirSync, renameSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { SettingsStore } from './settingsStore.js';

/**
 * The app was called Worldbuilder before it became Mundus Scriptus. These helpers carry a
 * Worldbuilder user's settings and worlds over to the new name on first launch. Nothing old is
 * ever deleted: app data is copied, and the worlds folder is renamed in place (never copied).
 */

/** What the app's own data folder holds that is worth keeping; caches are left behind. */
const KEPT = ['Local Storage', 'Preferences', 'Custom Dictionary.txt'];

/**
 * Copy settings and browser storage from the old data folder into the new one, once: only
 * while the new folder has no settings yet. settings.json goes last, so an interrupted copy
 * is simply tried again next launch. Returns whether anything was copied.
 */
export function carryOverAppData(oldDir: string, newDir: string): boolean {
  const oldSettings = join(oldDir, 'settings.json');
  const newSettings = join(newDir, 'settings.json');
  if (existsSync(newSettings) || !existsSync(oldSettings)) return false;
  mkdirSync(newDir, { recursive: true });
  for (const name of KEPT) {
    const from = join(oldDir, name);
    if (existsSync(from)) cpSync(from, join(newDir, name), { recursive: true, force: true });
  }
  cpSync(oldSettings, newSettings);
  return true;
}

const norm = (p: string) => {
  const r = resolve(p);
  return process.platform === 'win32' ? r.toLowerCase() : r;
};

/** `path` moved along with `from` → `to`, or null when it lies outside `from`. */
export function movedPath(path: string, from: string, to: string): string | null {
  const p = norm(path);
  const f = norm(from);
  if (p === f) return resolve(to);
  if (!p.startsWith(f + sep)) return null;
  return join(resolve(to), resolve(path).slice(resolve(from).length + 1));
}

/**
 * Rename the old worlds folder to the new one and point remembered worlds at it. Returns the
 * folder new worlds should go in. If the rename fails (a file is open, a sync tool holds it),
 * nothing moves, the old folder keeps being used, and it is tried again next launch.
 * Remembered paths are fixed up whenever the move has happened, so a crash between the rename
 * and the settings write is repaired on the next launch.
 */
export function moveWorldsFolder(
  oldDir: string,
  newDir: string,
  dataDir: string,
  rename: (from: string, to: string) => void = renameSync,
): string {
  if (existsSync(oldDir) && !existsSync(newDir)) {
    try {
      rename(oldDir, newDir);
    } catch {
      return oldDir;
    }
  }
  if (!existsSync(oldDir) && existsSync(newDir) && existsSync(join(dataDir, 'settings.json'))) {
    const settings = new SettingsStore(dataDir);
    const s = settings.get();
    const move = (p: string) => movedPath(p, oldDir, newDir);
    const stale =
      s.recentWorlds.some((w) => move(w.path)) || (s.lastWorldPath && move(s.lastWorldPath));
    if (stale) {
      settings.update((d) => {
        for (const w of d.recentWorlds) w.path = move(w.path) ?? w.path;
        if (d.lastWorldPath) d.lastWorldPath = move(d.lastWorldPath) ?? d.lastWorldPath;
      });
    }
  }
  return newDir;
}
