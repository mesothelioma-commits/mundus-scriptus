import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { tempDir } from '../test/helpers.js';
import { carryOverAppData, movedPath, moveWorldsFolder } from './rename.js';

const settingsJson = (worlds: string[], last: string | null) =>
  JSON.stringify({
    recentWorlds: worlds.map((path) => ({
      name: 'W',
      path,
      genre: 'blank',
      lastOpened: '2026-12-01T00:00:00.000Z',
    })),
    lastWorldPath: last,
  });

const read = (dir: string) => JSON.parse(readFileSync(join(dir, 'settings.json'), 'utf8'));

describe('carrying Worldbuilder data over to Mundus Scriptus', () => {
  it('copies settings and browser storage once, leaving the old folder and caches', () => {
    const root = tempDir();
    const oldDir = join(root, '@wb', 'desktop');
    const newDir = join(root, 'Mundus Scriptus');
    mkdirSync(join(oldDir, 'Local Storage', 'leveldb'), { recursive: true });
    mkdirSync(join(oldDir, 'Cache'));
    writeFileSync(join(oldDir, 'settings.json'), settingsJson([], null));
    writeFileSync(join(oldDir, 'Local Storage', 'leveldb', '000003.log'), 'pins');

    expect(carryOverAppData(oldDir, newDir)).toBe(true);
    expect(readFileSync(join(newDir, 'Local Storage', 'leveldb', '000003.log'), 'utf8')).toBe(
      'pins',
    );
    expect(existsSync(join(newDir, 'settings.json'))).toBe(true);
    expect(existsSync(join(newDir, 'Cache'))).toBe(false);
    expect(existsSync(join(oldDir, 'settings.json'))).toBe(true); // never removed

    // Second launch: the new folder has its own settings now, so nothing is copied over them.
    writeFileSync(join(newDir, 'settings.json'), '{"recentWorlds":[]}');
    writeFileSync(join(oldDir, 'settings.json'), 'stale');
    expect(carryOverAppData(oldDir, newDir)).toBe(false);
    expect(readFileSync(join(newDir, 'settings.json'), 'utf8')).toBe('{"recentWorlds":[]}');
  });

  it('does nothing for a new user with no old data', () => {
    const root = tempDir();
    expect(carryOverAppData(join(root, 'old'), join(root, 'new'))).toBe(false);
    expect(existsSync(join(root, 'new'))).toBe(false);
  });
});

describe('moving the worlds folder', () => {
  const setup = () => {
    const root = tempDir();
    const docs = join(root, 'Documents');
    const oldDir = join(docs, 'Worldbuilder');
    const newDir = join(docs, 'Mundus Scriptus');
    const data = join(root, 'data');
    const elsewhere = join(root, 'Elsewhere', 'Other.world');
    mkdirSync(join(oldDir, 'Saga.world'), { recursive: true });
    writeFileSync(join(oldDir, 'Saga.world', 'world.db'), 'db');
    mkdirSync(data);
    const saga = join(oldDir, 'Saga.world');
    writeFileSync(join(data, 'settings.json'), settingsJson([saga, elsewhere], saga));
    return { oldDir, newDir, data, elsewhere };
  };

  it('renames the folder and points remembered worlds inside it at the new place', () => {
    const { oldDir, newDir, data, elsewhere } = setup();
    expect(moveWorldsFolder(oldDir, newDir, data)).toBe(newDir);
    expect(existsSync(oldDir)).toBe(false);
    expect(readFileSync(join(newDir, 'Saga.world', 'world.db'), 'utf8')).toBe('db');
    const s = read(data);
    expect(s.recentWorlds.map((w: { path: string }) => w.path)).toEqual([
      join(newDir, 'Saga.world'),
      elsewhere,
    ]);
    expect(s.lastWorldPath).toBe(join(newDir, 'Saga.world'));

    // Second launch changes nothing.
    expect(moveWorldsFolder(oldDir, newDir, data)).toBe(newDir);
    expect(read(data)).toEqual(s);
  });

  it('leaves everything in place when the rename fails, and tries again later', () => {
    const { oldDir, newDir, data } = setup();
    const before = read(data);
    const locked = () => {
      throw new Error('EBUSY');
    };
    expect(moveWorldsFolder(oldDir, newDir, data, locked)).toBe(oldDir);
    expect(existsSync(join(oldDir, 'Saga.world', 'world.db'))).toBe(true);
    expect(existsSync(newDir)).toBe(false);
    expect(read(data)).toEqual(before);

    expect(moveWorldsFolder(oldDir, newDir, data)).toBe(newDir);
    expect(read(data).lastWorldPath).toBe(join(newDir, 'Saga.world'));
  });

  it('repairs remembered paths if the app stopped between the rename and the save', () => {
    const { oldDir, newDir, data } = setup();
    renameSync(oldDir, newDir); // renamed, but the settings were never updated
    expect(read(data).lastWorldPath).toBe(join(oldDir, 'Saga.world'));
    moveWorldsFolder(oldDir, newDir, data);
    expect(read(data).lastWorldPath).toBe(join(newDir, 'Saga.world'));
  });

  it('matches whole folder names only', () => {
    expect(movedPath('/d/Worldbuilder2/A.world', '/d/Worldbuilder', '/d/M')).toBeNull();
    expect(movedPath('/d/Worldbuilder/A.world', '/d/Worldbuilder', '/d/M')).toMatch(/A\.world$/);
  });
});
