import { describe, expect, it } from 'vitest';
import { tempWorld } from '../test/helpers.js';
import { NotFoundError } from '../errors.js';

describe('manuscript', () => {
  it('creates books, chapters and scenes in order', () => {
    const { manuscript: m } = tempWorld('blank');
    const book = m.createBook('Book two');
    const c1 = m.createChapter(book.id, 'One');
    const c2 = m.createChapter(book.id, 'Two');
    m.createScene(c1.id, 'A');
    m.createScene(c1.id, 'B');
    const binder = m.binder();
    expect(binder.map((b) => b.title)).toEqual(['Book one', 'Book two']);
    const b2 = binder[1]!;
    expect(b2.chapters.map((c) => c.title)).toEqual(['One', 'Two']);
    expect(b2.chapters[0]!.scenes.map((s) => s.title)).toEqual(['A', 'B']);
    expect(c2.position).toBe(1);
  });

  it('reorders scenes', () => {
    const { manuscript: m } = tempWorld('blank');
    const chapter = m.binder()[0]!.chapters[0]!;
    const s2 = m.createScene(chapter.id, 'Second');
    const s3 = m.createScene(chapter.id, 'Third');
    const s1 = chapter.scenes[0]!;
    m.reorderScenes([s3.id, s1.id, s2.id]);
    expect(m.binder()[0]!.chapters[0]!.scenes.map((s) => s.title)).toEqual(['Third', '', 'Second']);
  });

  it('saves content, counts words and totals the book', () => {
    const { manuscript: m } = tempWorld('blank');
    const book = m.binder()[0]!;
    const scene = book.chapters[0]!.scenes[0]!;
    const doc = {
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'The tide turned.' }] }],
    };
    const saved = m.updateScene(scene.id, { content: doc, text: 'The tide turned.' });
    expect(saved.wordCount).toBe(3);
    expect(saved.content).toEqual(doc);
    const other = m.createScene(book.chapters[0]!.id, 'More');
    m.updateScene(other.id, { text: 'Two words' });
    expect(m.bookWordCount(book.id)).toBe(5);
  });

  it('moves a scene to another chapter at the end', () => {
    const { manuscript: m } = tempWorld('blank');
    const book = m.binder()[0]!;
    const target = m.createChapter(book.id, 'Target');
    m.createScene(target.id, 'Existing');
    const moved = m.updateScene(book.chapters[0]!.scenes[0]!.id, { chapterId: target.id });
    expect(moved.chapterId).toBe(target.id);
    expect(moved.position).toBe(1);
  });

  it('deletes a book with everything in it', () => {
    const w = tempWorld('blank');
    const book = w.manuscript.binder()[0]!;
    w.manuscript.deleteBook(book.id);
    expect(w.manuscript.binder()).toEqual([]);
    expect(w.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM scene')!.n).toBe(0);
    expect(w.search('Scene')).toEqual([]);
    expect(() => w.manuscript.getBook(book.id)).toThrow(NotFoundError);
  });
});
