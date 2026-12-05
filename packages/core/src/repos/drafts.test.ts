import { describe, expect, it } from 'vitest';
import { tempDir, tempWorld } from '../test/helpers.js';
import { assembleBook } from '../export/book.js';
import { exportWorld, importWorld } from '../export/worldArchive.js';
import { NotFoundError } from '../errors.js';
import type { WorldHandle } from '../world/world.js';
import { placeAfter } from './drafts.js';

const doc = (text: string, marks?: unknown[]) => ({
  type: 'doc',
  content: [{ type: 'paragraph', content: [{ type: 'text', text, ...(marks ? { marks } : {}) }] }],
});

function write(w: WorldHandle, sceneId: string, text: string) {
  w.manuscript.updateScene(sceneId, { content: doc(text), text });
}

/** A book with two chapters of one scene each. */
function setup() {
  const w = tempWorld('blank');
  const book = w.manuscript.binder()[0]!;
  const c1 = book.chapters[0]!;
  const s1 = c1.scenes[0]!;
  const c2 = w.manuscript.createChapter(book.id, 'The Race');
  const s2 = w.manuscript.createScene(c2.id, 'Start');
  write(w, s1.id, 'Old opening words.');
  write(w, s2.id, 'Old race.');
  return { w, book, c1, s1, c2, s2 };
}

const texts = (w: WorldHandle, bookId: string, mix?: Parameters<typeof assembleBook>[2]) =>
  assembleBook(w, bookId, mix)!.chapters.map((c) =>
    c.scenes.map((s) => JSON.stringify(s).match(/"text":"([^"]*)"/)![1]).join('|'),
  );

describe('drafts', () => {
  it('freezes the book: later writing leaves the draft as it was', () => {
    const { w, book, s1 } = setup();
    const d1 = w.drafts.create(book.id);
    expect(d1).toMatchObject({ name: 'Draft 1', kind: 'draft', wordCount: 5 });
    write(w, s1.id, 'New opening.');
    const snap = w.drafts.get(d1.id).snapshot;
    expect(snap.chapters.map((c) => c.title)).toEqual(['', 'The Race']);
    expect(snap.chapters[0]!.scenes[0]!.text).toBe('Old opening words.');
    // The next draft is numbered on; a final version doesn't count as a draft.
    expect(w.drafts.create(book.id, { kind: 'final' }).name).toBe('Final version');
    expect(w.drafts.create(book.id).name).toBe('Draft 2');
    expect(w.drafts.list(book.id).map((d) => d.name)).toEqual([
      'Draft 1',
      'Final version',
      'Draft 2',
    ]);
  });

  it('leaves comments with the current draft', () => {
    const { w, book, s1 } = setup();
    const c = w.comments.create({ sceneId: s1.id, quote: 'Old', body: 'hm' });
    w.manuscript.updateScene(s1.id, {
      content: doc('Old opening words.', [{ type: 'comment', attrs: { commentId: c.id } }]),
    });
    const d = w.drafts.create(book.id);
    expect(JSON.stringify(w.drafts.get(d.id).snapshot)).not.toContain(c.id);
    expect(JSON.stringify(w.manuscript.getScene(s1.id).content)).toContain(c.id);
  });

  it('renames, re-notes and deletes drafts; deleting the book deletes them', () => {
    const { w, book } = setup();
    const d = w.drafts.create(book.id, { name: 'First pass', note: 'Before notes' });
    expect(w.drafts.update(d.id, { name: 'Alpha', kind: 'final' })).toMatchObject({
      name: 'Alpha',
      kind: 'final',
      note: 'Before notes',
    });
    w.drafts.delete(d.id);
    expect(() => w.drafts.get(d.id)).toThrow(NotFoundError);
    w.drafts.create(book.id);
    w.manuscript.deleteBook(book.id);
    expect(w.db.all('SELECT * FROM book_draft')).toHaveLength(0);
  });

  it('exports the current draft, an older one, or a mix of chapters', () => {
    const { w, book, s1, c2, s2 } = setup();
    const d1 = w.drafts.create(book.id);
    write(w, s1.id, 'New opening.');
    write(w, s2.id, 'New race.');
    const c3 = w.manuscript.createChapter(book.id, 'Added later');
    write(w, w.manuscript.createScene(c3.id, '').id, 'Brand new.');

    expect(texts(w, book.id)).toEqual(['New opening.', 'New race.', 'Brand new.']);
    expect(texts(w, book.id, { mix: { base: d1.id } })).toEqual([
      'Old opening words.',
      'Old race.',
    ]);
    // The current chapters, with chapter two as it read in the first draft. A chapter the
    // draft never had stays current.
    expect(
      texts(w, book.id, { mix: { base: 'current', chapters: { [c2.id]: d1.id, [c3.id]: d1.id } } }),
    ).toEqual(['New opening.', 'Old race.', 'Brand new.']);
    const mixed = assembleBook(w, book.id, { mix: { chapters: { [c2.id]: d1.id } } })!;
    expect(mixed.chapters.map((c) => c.tocLabel)).toEqual([
      'Chapter One',
      'Chapter Two: The Race',
      'Chapter Three: Added later',
    ]);
    expect(mixed.wordCount).toBe(2 + 2 + 2);
    expect(() => assembleBook(w, book.id, { mix: { base: 'nope' } })).toThrow(NotFoundError);
  });

  it('copies a scene back into the current draft, saving the current text first', () => {
    const { w, book, s1 } = setup();
    const d1 = w.drafts.create(book.id);
    write(w, s1.id, 'New opening.');
    const days = () => JSON.stringify(w.db.all('SELECT * FROM writing_day'));
    const before = days();
    const { sceneIds, safety } = w.drafts.restore(d1.id, { sceneId: s1.id });
    expect(sceneIds).toEqual([s1.id]);
    expect(w.manuscript.getSceneText(s1.id)).toBe('Old opening words.');
    expect(w.manuscript.getScene(s1.id).wordCount).toBe(3);
    expect(w.drafts.get(safety.id).snapshot.chapters[0]!.scenes[0]!.text).toBe('New opening.');
    expect(safety).toMatchObject({
      kind: 'backup',
      name: 'Before copying back Chapter 1, Scene 1',
    });
    // An automatic copy isn't a draft: the next draft is still number 2.
    expect(w.drafts.create(book.id).name).toBe('Draft 2');
    expect(days()).toBe(before); // restoring isn't writing
  });

  it('brings back a deleted scene and a deleted chapter where they were', () => {
    const { w, book, c1, s1, c2, s2 } = setup();
    const extra = w.manuscript.createScene(c1.id, 'Second');
    write(w, extra.id, 'Middle bit.');
    const d1 = w.drafts.create(book.id);
    w.manuscript.deleteScene(s1.id);
    w.manuscript.deleteChapter(c2.id);

    w.drafts.restore(d1.id, { sceneId: s1.id });
    const after = w.manuscript.binder()[0]!;
    expect(after.chapters[0]!.scenes.map((s) => s.id)).toEqual([s1.id, extra.id]);

    w.drafts.restore(d1.id, { chapterId: c2.id });
    const again = w.manuscript.binder()[0]!;
    expect(again.chapters.map((c) => c.id)).toEqual([c1.id, c2.id]);
    expect(again.chapters[1]!.title).toBe('The Race');
    expect(w.manuscript.getSceneText(s2.id)).toBe('Old race.');
    expect(w.search('race').some((h) => h.id === s2.id)).toBe(true);
  });

  it('restores a chapter to read exactly as it did', () => {
    const { w, book, c1, s1 } = setup();
    const d1 = w.drafts.create(book.id);
    const added = w.manuscript.createScene(c1.id, 'Added');
    w.manuscript.updateChapter(c1.id, { title: 'Renamed' });
    write(w, s1.id, 'Changed.');
    w.drafts.restore(d1.id, { chapterId: c1.id });
    const c = w.manuscript.binder()[0]!.chapters[0]!;
    expect(c.title).toBe('');
    expect(c.scenes.map((s) => s.id)).toEqual([s1.id]);
    expect(w.manuscript.getSceneText(s1.id)).toBe('Old opening words.');
    expect(() => w.manuscript.getScene(added.id)).toThrow(NotFoundError);
    // ...and the safety draft still has the added scene.
    const safety = w.drafts.list(book.id).at(-1)!;
    expect(w.drafts.get(safety.id).snapshot.chapters[0]!.scenes.map((s) => s.id)).toContain(
      added.id,
    );
  });

  it('keeps drafts through a world archive', async () => {
    const { w, book } = setup();
    w.drafts.create(book.id, { name: 'Kept' });
    const copy = await importWorld(tempDir(), await exportWorld(w));
    const drafts = copy.drafts.list(book.id);
    expect(drafts.map((d) => d.name)).toEqual(['Kept']);
    expect(copy.drafts.get(drafts[0]!.id).snapshot.chapters).toHaveLength(2);
    copy.close();
  });
});

describe('placeAfter', () => {
  it('puts an item back after its nearest surviving predecessor', () => {
    expect(placeAfter(['a', 'c', 'x'], 'x', ['a', 'b', 'x', 'c'])).toEqual(['a', 'x', 'c']);
    expect(placeAfter(['c', 'x'], 'x', ['a', 'x', 'c'])).toEqual(['x', 'c']);
    expect(placeAfter(['x', 'q'], 'x', ['x'])).toEqual(['x', 'q']);
  });
});
