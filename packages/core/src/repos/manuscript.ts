import { newId, now, type Db } from '../db/database.js';
import { NotFoundError } from '../errors.js';
import { countWords } from '../shared/text/wordCount.js';
import type { UpdateBookInput, UpdateChapterInput, UpdateSceneInput } from '../shared/schemas.js';
import type { BinderBook, Book, Chapter, Scene, SceneMeta, SceneStatus } from '../shared/types.js';
import { bookLayoutSchema, parseBookDetails } from '../shared/book.js';
import { GoalsRepo } from './goals.js';
import { indexSearch, removeSearch } from './search.js';

interface BookRow {
  id: string;
  title: string;
  position: number;
  synopsis: string;
  word_goal: number | null;
  deadline: string | null;
  layout: string;
  details: string;
  created_at: string;
  updated_at: string;
}
interface ChapterRow {
  id: string;
  book_id: string;
  title: string;
  position: number;
  numbered: number;
  created_at: string;
  updated_at: string;
}
interface SceneRow {
  id: string;
  chapter_id: string;
  title: string;
  position: number;
  status: string;
  pov_entry_id: string | null;
  synopsis: string;
  word_count: number;
  content?: string | null;
  created_at: string;
  updated_at: string;
}

const toBook = (r: BookRow): Book => ({
  id: r.id,
  title: r.title,
  position: r.position,
  synopsis: r.synopsis,
  wordGoal: r.word_goal,
  deadline: r.deadline,
  layout: bookLayoutSchema.catch('novel').parse(r.layout),
  details: parseBookDetails(safeJson(r.details)),
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

const toChapter = (r: ChapterRow): Chapter => ({
  id: r.id,
  bookId: r.book_id,
  title: r.title,
  position: r.position,
  numbered: r.numbered !== 0,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

function safeJson(s: string): unknown {
  try {
    return JSON.parse(s);
  } catch {
    return {};
  }
}

const toSceneMeta = (r: SceneRow): SceneMeta => ({
  id: r.id,
  chapterId: r.chapter_id,
  title: r.title,
  position: r.position,
  status: r.status as SceneStatus,
  povEntryId: r.pov_entry_id,
  synopsis: r.synopsis,
  wordCount: r.word_count,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

const SCENE_META_COLS =
  'id, chapter_id, title, position, status, pov_entry_id, synopsis, word_count, created_at, updated_at';

export class ManuscriptRepo {
  constructor(private db: Db) {}

  /** The whole manuscript tree, without scene content. */
  binder(): BinderBook[] {
    const books = this.db.all<BookRow>('SELECT * FROM book ORDER BY position').map(toBook);
    const chapters = this.db
      .all<ChapterRow>('SELECT * FROM chapter ORDER BY position')
      .map(toChapter);
    const scenes = this.db
      .all<SceneRow>(`SELECT ${SCENE_META_COLS} FROM scene ORDER BY position`)
      .map(toSceneMeta);
    return books.map((b) => ({
      ...b,
      chapters: chapters
        .filter((c) => c.bookId === b.id)
        .map((c) => ({ ...c, scenes: scenes.filter((s) => s.chapterId === c.id) })),
    }));
  }

  /** Rebuild the search index for every scene (after an import). */
  reindexSearch() {
    for (const s of this.db.all<{ id: string; title: string; text: string }>(
      'SELECT id, title, text FROM scene',
    )) {
      indexSearch(this.db, 'scene', s.id, s.title, s.text);
    }
  }

  // Books

  getBook(id: string): Book {
    const row = this.db.get<BookRow>('SELECT * FROM book WHERE id = ?', [id]);
    if (!row) throw new NotFoundError('Book');
    return toBook(row);
  }

  createBook(title: string): Book {
    const id = newId();
    const t = now();
    const position = this.nextPosition('book');
    this.db.run(
      'INSERT INTO book (id, title, position, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
      [id, title, position, t, t],
    );
    return this.getBook(id);
  }

  updateBook(id: string, input: UpdateBookInput): Book {
    return this.db.tx(() => {
      const book = this.getBook(id);
      this.patch('book', id, {
        title: input.title,
        synopsis: input.synopsis,
        word_goal: input.wordGoal,
        deadline: input.deadline,
        layout: input.layout,
        // Merge, so two dialogs editing different fields never overwrite each other.
        details: input.details
          ? JSON.stringify(parseBookDetails({ ...book.details, ...input.details }))
          : undefined,
      });
      return this.getBook(id);
    });
  }

  deleteBook(id: string) {
    this.db.tx(() => {
      const sceneIds = this.db.all<{ id: string }>(
        'SELECT s.id FROM scene s JOIN chapter c ON c.id = s.chapter_id WHERE c.book_id = ?',
        [id],
      );
      for (const s of sceneIds) removeSearch(this.db, 'scene', s.id);
      if (this.db.run('DELETE FROM book WHERE id = ?', [id]).changes === 0)
        throw new NotFoundError('Book');
    });
  }

  reorderBooks(ids: string[]) {
    this.reorder('book', ids);
  }

  // Chapters

  getChapter(id: string): Chapter {
    const row = this.db.get<ChapterRow>('SELECT * FROM chapter WHERE id = ?', [id]);
    if (!row) throw new NotFoundError('Chapter');
    return toChapter(row);
  }

  createChapter(bookId: string, title: string, numbered = true, id: string = newId()): Chapter {
    this.getBook(bookId);
    const t = now();
    const position = this.nextPosition('chapter', 'book_id', bookId);
    this.db.run(
      'INSERT INTO chapter (id, book_id, title, position, numbered, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [id, bookId, title, position, numbered ? 1 : 0, t, t],
    );
    return this.getChapter(id);
  }

  updateChapter(id: string, input: UpdateChapterInput): Chapter {
    const chapter = this.getChapter(id);
    let position: number | undefined;
    if (input.bookId && input.bookId !== chapter.bookId) {
      this.getBook(input.bookId);
      position = this.nextPosition('chapter', 'book_id', input.bookId);
    }
    this.patch('chapter', id, {
      title: input.title,
      book_id: input.bookId,
      position,
      numbered: input.numbered === undefined ? undefined : input.numbered ? 1 : 0,
    });
    return this.getChapter(id);
  }

  deleteChapter(id: string) {
    this.db.tx(() => {
      for (const s of this.db.all<{ id: string }>('SELECT id FROM scene WHERE chapter_id = ?', [
        id,
      ])) {
        removeSearch(this.db, 'scene', s.id);
      }
      if (this.db.run('DELETE FROM chapter WHERE id = ?', [id]).changes === 0)
        throw new NotFoundError('Chapter');
    });
  }

  reorderChapters(ids: string[]) {
    this.reorder('chapter', ids);
  }

  // Scenes

  getScene(id: string): Scene {
    const row = this.db.get<SceneRow>(
      `SELECT ${SCENE_META_COLS}, content FROM scene WHERE id = ?`,
      [id],
    );
    if (!row) throw new NotFoundError('Scene');
    return { ...toSceneMeta(row), content: row.content ? JSON.parse(row.content) : null };
  }

  getSceneText(id: string): string {
    const row = this.db.get<{ text: string }>('SELECT text FROM scene WHERE id = ?', [id]);
    if (!row) throw new NotFoundError('Scene');
    return row.text;
  }

  createScene(chapterId: string, title: string, id: string = newId()): Scene {
    this.getChapter(chapterId);
    const t = now();
    const position = this.nextPosition('scene', 'chapter_id', chapterId);
    this.db.run(
      'INSERT INTO scene (id, chapter_id, title, position, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
      [id, chapterId, title, position, t, t],
    );
    indexSearch(this.db, 'scene', id, title, '');
    return this.getScene(id);
  }

  /** `countWriting: false` keeps the change out of today's word count (restoring a draft). */
  updateScene(id: string, input: UpdateSceneInput, { countWriting = true } = {}): Scene {
    return this.db.tx(() => {
      const scene = this.getScene(id);
      let position: number | undefined;
      if (input.chapterId && input.chapterId !== scene.chapterId) {
        this.getChapter(input.chapterId);
        position = this.nextPosition('scene', 'chapter_id', input.chapterId);
      }
      this.patch('scene', id, {
        title: input.title,
        chapter_id: input.chapterId,
        position,
        status: input.status,
        pov_entry_id: input.povEntryId,
        synopsis: input.synopsis,
        content: input.content === undefined ? undefined : JSON.stringify(input.content),
        text: input.text,
        word_count: input.text === undefined ? undefined : countWords(input.text),
      });
      if (input.text !== undefined && countWriting) {
        // Count today's writing: the change in this scene's length.
        new GoalsRepo(this.db).recordDelta(countWords(input.text) - scene.wordCount);
      }
      if (input.text !== undefined || input.title !== undefined) {
        indexSearch(
          this.db,
          'scene',
          id,
          input.title ?? scene.title,
          input.text ?? this.getSceneText(id),
        );
      }
      return this.getScene(id);
    });
  }

  deleteScene(id: string) {
    this.db.tx(() => {
      removeSearch(this.db, 'scene', id);
      if (this.db.run('DELETE FROM scene WHERE id = ?', [id]).changes === 0)
        throw new NotFoundError('Scene');
    });
  }

  reorderScenes(ids: string[]) {
    this.reorder('scene', ids);
  }

  /** Total words per book, for goals and the status bar. */
  bookWordCount(bookId: string): number {
    const row = this.db.get<{ total: number | null }>(
      'SELECT SUM(s.word_count) AS total FROM scene s JOIN chapter c ON c.id = s.chapter_id WHERE c.book_id = ?',
      [bookId],
    );
    return row?.total ?? 0;
  }

  // Helpers

  private nextPosition(
    table: 'book' | 'chapter' | 'scene',
    parentCol?: string,
    parentId?: string,
  ): number {
    const where = parentCol ? `WHERE ${parentCol} = ?` : '';
    const row = this.db.get<{ max: number | null }>(
      `SELECT MAX(position) AS max FROM ${table} ${where}`,
      parentId ? [parentId] : [],
    );
    return (row?.max ?? -1) + 1;
  }

  private reorder(table: 'book' | 'chapter' | 'scene', ids: string[]) {
    this.db.tx(() => {
      ids.forEach((id, i) => this.db.run(`UPDATE ${table} SET position = ? WHERE id = ?`, [i, id]));
    });
  }

  private patch(
    table: string,
    id: string,
    values: Record<string, string | number | null | undefined>,
  ) {
    const entries = Object.entries(values).filter(([, v]) => v !== undefined) as [
      string,
      string | number | null,
    ][];
    const sets = [...entries.map(([k]) => `${k} = ?`), 'updated_at = ?'];
    this.db.run(`UPDATE ${table} SET ${sets.join(', ')} WHERE id = ?`, [
      ...entries.map(([, v]) => v),
      now(),
      id,
    ]);
  }
}
