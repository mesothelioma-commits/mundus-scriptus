import { mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { tempDir } from '../test/helpers.js';
import { openWorld } from '../world/world.js';
import { MIGRATIONS } from './migrations.js';

/** The schema version the previous release (0.1.0) shipped with. */
const RELEASED_0_1_0 = 5;

/** A world folder exactly as version 0.1.0 left it, with some writing in it. */
function oldWorld() {
  const dir = join(tempDir(), 'Old.world');
  mkdirSync(join(dir, 'assets'), { recursive: true });
  const db = new DatabaseSync(join(dir, 'world.sqlite'));
  db.exec('PRAGMA journal_mode = WAL;');
  for (const sql of MIGRATIONS.slice(0, RELEASED_0_1_0)) db.exec(sql);
  db.exec(`PRAGMA user_version = ${RELEASED_0_1_0}`);
  const t = '2026-11-01T00:00:00.000Z';
  db.exec(`
    INSERT INTO world (id, name, genre, created_at) VALUES ('w1', 'Old World', 'fantasy', '${t}');
    INSERT INTO book (id, title, position, synopsis, word_goal, deadline, created_at, updated_at)
      VALUES ('b1', 'The Long Tide', 0, 'A synopsis', 90000, NULL, '${t}', '${t}');
    INSERT INTO chapter (id, book_id, title, position, created_at, updated_at)
      VALUES ('c1', 'b1', 'Chapter 1 - The Race', 0, '${t}', '${t}'),
             ('c2', 'b1', 'Chapter 2', 1, '${t}', '${t}');
    INSERT INTO scene (id, chapter_id, title, position, status, synopsis, content, text, word_count, created_at, updated_at)
      VALUES ('s1', 'c1', 'Scene 1', 0, 'draft', '', '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Every word kept."}]}]}', 'Every word kept.', 3, '${t}', '${t}');
  `);
  db.close();
  return dir;
}

describe('opening a world from an older version', () => {
  it('upgrades it in place without losing any writing', () => {
    const w = openWorld(oldWorld());
    try {
      const [book] = w.manuscript.binder();
      expect(book!.title).toBe('The Long Tide');
      expect(book!.synopsis).toBe('A synopsis');
      expect(book!.wordGoal).toBe(90000);
      expect(book!.layout).toBe('novel');
      expect(book!.details.author).toBe('');
      expect(book!.chapters.map((c) => [c.title, c.numbered])).toEqual([
        ['Chapter 1 - The Race', true],
        ['Chapter 2', true],
      ]);
      const scene = w.manuscript.getScene('s1');
      expect(scene.content).toMatchObject({ type: 'doc' });
      expect(w.manuscript.getSceneText('s1')).toBe('Every word kept.');
      // Newer features work on the upgraded world: a draft of the old book.
      const draft = w.drafts.create(book!.id);
      expect(w.drafts.get(draft.id).snapshot.chapters).toHaveLength(2);
      const plan = w.brainstorms.create({ kind: 'structure', subjectId: book!.id });
      expect(w.brainstorms.list({ subjectId: book!.id })).toEqual([plan]);
      expect(w.db.get<{ user_version: number }>('PRAGMA user_version')!.user_version).toBe(
        MIGRATIONS.length,
      );
    } finally {
      w.close();
    }
  });

  it('keeps a copy of the world as it was before upgrading', () => {
    const dir = oldWorld();
    openWorld(dir).close();
    const backups = readdirSync(join(dir, 'backups'));
    expect(backups).toHaveLength(1);
    expect(backups[0]).toMatch(/^world-before-update-schema5-.*\.sqlite$/);

    const copy = new DatabaseSync(join(dir, 'backups', backups[0]!), { readOnly: true });
    try {
      expect(copy.prepare('PRAGMA user_version').get()).toEqual({ user_version: 5 });
      expect(copy.prepare('SELECT text FROM scene').get()).toEqual({ text: 'Every word kept.' });
    } finally {
      copy.close();
    }

    // Opening it again makes no further copies: nothing changes shape.
    openWorld(dir).close();
    expect(readdirSync(join(dir, 'backups'))).toHaveLength(1);
  });
});
