import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { tempDir, tempWorld } from '../test/helpers.js';
import { createWorld, openWorld, worldFolderName } from './world.js';
import { NotFoundError } from '../errors.js';

describe('worlds', () => {
  it('creates a world folder ready to write in', () => {
    const w = tempWorld('fantasy', 'Hollowmere');
    expect(w.dir.endsWith('Hollowmere.world')).toBe(true);
    expect(existsSync(join(w.dir, 'world.sqlite'))).toBe(true);
    expect(existsSync(w.assetsDir)).toBe(true);
    expect(w.world).toMatchObject({ name: 'Hollowmere', genre: 'fantasy' });

    const binder = w.manuscript.binder();
    expect(binder).toHaveLength(1);
    // New chapters and scenes are untitled: the app shows them as "Chapter 1" and "Scene 1".
    expect(binder[0]!.chapters[0]!.title).toBe('');
    expect(binder[0]!.chapters[0]!.numbered).toBe(true);
    expect(binder[0]!.chapters[0]!.scenes[0]!.title).toBe('');
    expect(binder[0]!.layout).toBe('novel');
    expect(binder[0]!.details.author).toBe('');
  });

  it('seeds the entry types for the chosen genre', () => {
    expect(
      tempWorld('fantasy')
        .codex.templates()
        .map((t) => t.type),
    ).toContain('settlement');
    expect(
      tempWorld('scifi')
        .codex.templates()
        .map((t) => t.type),
    ).toContain('ship');
    expect(
      tempWorld('blank')
        .codex.templates()
        .map((t) => t.type),
    ).toEqual(['character', 'place']);
  });

  it('never overwrites an existing world with the same name', () => {
    const dir = tempDir();
    const a = createWorld(dir, { name: 'Twin', genre: 'blank' });
    const b = createWorld(dir, { name: 'Twin', genre: 'blank' });
    expect(a.dir).not.toBe(b.dir);
    expect(b.dir.endsWith('Twin 2.world')).toBe(true);
    a.close();
    b.close();
  });

  it('reopens a world with its data', () => {
    const dir = tempDir();
    const w = createWorld(dir, { name: 'Persist', genre: 'modern' });
    w.codex.createEntry({ type: 'character', name: 'Ada' });
    const path = w.dir;
    w.close();
    const again = openWorld(path);
    expect(again.codex.entries().map((e) => e.name)).toEqual(['Ada']);
    again.close();
  });

  it('refuses folders that are not worlds', () => {
    expect(() => openWorld(tempDir())).toThrow(NotFoundError);
  });

  it('makes safe folder names', () => {
    expect(worldFolderName('The <Drowned> Kingdoms?')).toBe('The Drowned Kingdoms');
    expect(worldFolderName('  ...  ')).toBe('Untitled world');
    expect(worldFolderName('Ends with dot.')).toBe('Ends with dot');
  });
});
