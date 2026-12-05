import { newId, now, type Db } from '../db/database.js';
import { NotFoundError } from '../errors.js';
import {
  createDraftInput,
  DRAFT_KINDS,
  currentDraftNumber,
  draftSnapshotSchema,
  type BookDraft,
  type BookDraftFull,
  type CreateDraftInput,
  type DraftKind,
  type DraftSnapshot,
  type RestoreDraftInput,
  type UpdateDraftInput,
} from '../shared/drafts.js';
import { chapterNumbers, cleanTitle } from '../shared/book.js';
import type { ManuscriptRepo } from './manuscript.js';

interface DraftRow {
  id: string;
  book_id: string;
  name: string;
  kind: string;
  note: string;
  word_count: number;
  snapshot?: string;
  created_at: string;
  updated_at: string;
}

const META_COLS = 'id, book_id, name, kind, note, word_count, created_at, updated_at';

const toDraft = (r: DraftRow): BookDraft => ({
  id: r.id,
  bookId: r.book_id,
  name: r.name,
  kind: ((DRAFT_KINDS as readonly string[]).includes(r.kind) ? r.kind : 'draft') as DraftKind,
  note: r.note,
  wordCount: r.word_count,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

interface PMNode {
  marks?: { type: string }[];
  content?: PMNode[];
}

/** Remove every comment mark from a document in place: comments belong to the current draft. */
function stripComments(node: PMNode) {
  if (node.marks) {
    node.marks = node.marks.filter((m) => m.type !== 'comment');
    if (!node.marks.length) delete node.marks;
  }
  for (const child of node.content ?? []) stripComments(child);
}

/** Saved drafts of books. A book's drafts go when the book is deleted. */
export class DraftsRepo {
  constructor(
    private db: Db,
    private manuscript: ManuscriptRepo,
  ) {}

  /** A book's drafts, oldest first. */
  list(bookId: string): BookDraft[] {
    return this.db
      .all<DraftRow>(
        `SELECT ${META_COLS} FROM book_draft WHERE book_id = ? ORDER BY created_at, rowid`,
        [bookId],
      )
      .map(toDraft);
  }

  get(id: string): BookDraftFull {
    const row = this.db.get<DraftRow>('SELECT * FROM book_draft WHERE id = ?', [id]);
    if (!row) throw new NotFoundError('Draft');
    return { ...toDraft(row), snapshot: parseSnapshot(row.snapshot ?? '') };
  }

  /** The book as it stands now, in the shape a draft keeps it. */
  snapshotOf(bookId: string): DraftSnapshot {
    const book = this.manuscript.binder().find((b) => b.id === bookId);
    if (!book) throw new NotFoundError('Book');
    return {
      title: book.title,
      chapters: book.chapters.map((c) => ({
        id: c.id,
        title: c.title,
        numbered: c.numbered,
        scenes: c.scenes.map((s) => {
          const content = this.manuscript.getScene(s.id).content as PMNode | null;
          if (content) stripComments(content);
          return {
            id: s.id,
            title: s.title,
            synopsis: s.synopsis,
            content,
            text: this.manuscript.getSceneText(s.id),
            wordCount: s.wordCount,
          };
        }),
      })),
    };
  }

  /** Freeze the book as it is now. Writing carries on in the same place. */
  create(bookId: string, input: CreateDraftInput = {}): BookDraft {
    const { name, kind, note } = createDraftInput.parse(input);
    const snapshot = this.snapshotOf(bookId);
    const id = newId();
    const t = now();
    const words = snapshot.chapters.reduce(
      (n, c) => n + c.scenes.reduce((m, s) => m + s.wordCount, 0),
      0,
    );
    const fallback =
      kind === 'final'
        ? 'Final version'
        : kind === 'backup'
          ? 'Automatic copy'
          : `Draft ${currentDraftNumber(this.list(bookId))}`;
    this.db.run(
      `INSERT INTO book_draft (id, book_id, name, kind, note, word_count, snapshot, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, bookId, name ?? fallback, kind, note, words, JSON.stringify(snapshot), t, t],
    );
    return toDraft(
      this.db.get<DraftRow>(`SELECT ${META_COLS} FROM book_draft WHERE id = ?`, [id])!,
    );
  }

  update(id: string, input: UpdateDraftInput): BookDraft {
    const d = this.get(id);
    this.db.run('UPDATE book_draft SET name = ?, note = ?, kind = ?, updated_at = ? WHERE id = ?', [
      input.name ?? d.name,
      input.note ?? d.note,
      input.kind ?? d.kind,
      now(),
      id,
    ]);
    return toDraft(
      this.db.get<DraftRow>(`SELECT ${META_COLS} FROM book_draft WHERE id = ?`, [id])!,
    );
  }

  delete(id: string) {
    if (this.db.run('DELETE FROM book_draft WHERE id = ?', [id]).changes === 0)
      throw new NotFoundError('Draft');
  }

  /**
   * Copy a scene or a whole chapter from a draft into the current draft, bringing it back if it
   * was deleted. The current text is saved as a draft first, so nothing is lost.
   * Returns the scenes whose text changed.
   */
  restore(draftId: string, target: RestoreDraftInput): { sceneIds: string[]; safety: BookDraft } {
    const draft = this.get(draftId);
    const chapters = draft.snapshot.chapters;
    return this.db.tx(() => {
      if ('sceneId' in target) {
        const chapter = chapters.find((c) => c.scenes.some((s) => s.id === target.sceneId));
        const scene = chapter?.scenes.find((s) => s.id === target.sceneId);
        if (!chapter || !scene) throw new NotFoundError('Scene in that draft');
        const safety = this.create(draft.bookId, {
          kind: 'backup',
          name: `Before copying back ${partLabel(chapters, chapter.id, scene.id)}`,
        });
        const chapterId = this.ensureChapter(draft.bookId, chapters, chapter.id);
        this.putScene(chapterId, chapter.scenes, scene.id);
        return { sceneIds: [scene.id], safety };
      }
      const chapter = chapters.find((c) => c.id === target.chapterId);
      if (!chapter) throw new NotFoundError('Chapter in that draft');
      const safety = this.create(draft.bookId, {
        kind: 'backup',
        name: `Before copying back ${partLabel(chapters, chapter.id)}`,
      });
      const chapterId = this.ensureChapter(draft.bookId, chapters, chapter.id);
      this.manuscript.updateChapter(chapterId, {
        title: chapter.title,
        numbered: chapter.numbered,
      });
      // The chapter reads as it did: its scenes, in that order, and nothing added since.
      const keep = new Set(chapter.scenes.map((s) => s.id));
      for (const s of this.scenesIn(chapterId)) if (!keep.has(s)) this.manuscript.deleteScene(s);
      for (const s of chapter.scenes) this.putScene(chapterId, chapter.scenes, s.id);
      this.manuscript.reorderScenes(chapter.scenes.map((s) => s.id));
      return { sceneIds: chapter.scenes.map((s) => s.id), safety };
    });
  }

  // Helpers

  private scenesIn(chapterId: string): string[] {
    return this.db
      .all<{ id: string }>('SELECT id FROM scene WHERE chapter_id = ? ORDER BY position', [
        chapterId,
      ])
      .map((r) => r.id);
  }

  private chaptersIn(bookId: string): string[] {
    return this.db
      .all<{ id: string }>('SELECT id FROM chapter WHERE book_id = ? ORDER BY position', [bookId])
      .map((r) => r.id);
  }

  /** The chapter's id in the current draft, recreating it after its old neighbour if deleted. */
  private ensureChapter(
    bookId: string,
    chapters: DraftSnapshot['chapters'],
    chapterId: string,
  ): string {
    if (this.db.get('SELECT 1 FROM chapter WHERE id = ?', [chapterId])) return chapterId;
    const old = chapters.find((c) => c.id === chapterId)!;
    this.manuscript.createChapter(bookId, old.title, old.numbered, chapterId);
    this.manuscript.reorderChapters(
      placeAfter(
        this.chaptersIn(bookId),
        chapterId,
        chapters.map((c) => c.id),
      ),
    );
    return chapterId;
  }

  /** Put a draft's scene into a chapter: replace its text, or bring it back if deleted. */
  private putScene(
    chapterId: string,
    siblings: DraftSnapshot['chapters'][number]['scenes'],
    id: string,
  ) {
    const scene = siblings.find((s) => s.id === id)!;
    const exists = this.db.get<{ chapter_id: string }>(
      'SELECT chapter_id FROM scene WHERE id = ?',
      [id],
    );
    if (!exists) this.manuscript.createScene(chapterId, scene.title, id);
    this.manuscript.updateScene(
      id,
      {
        title: scene.title,
        synopsis: scene.synopsis,
        content: scene.content ?? null,
        text: scene.text,
        ...(exists && exists.chapter_id !== chapterId ? { chapterId } : {}),
      },
      { countWriting: false },
    );
    if (!exists)
      this.manuscript.reorderScenes(
        placeAfter(
          this.scenesIn(chapterId),
          id,
          siblings.map((s) => s.id),
        ),
      );
  }
}

/**
 * Order `current` so that `id` sits right after the nearest item that came before it in
 * `original`; at the start if none of those are still there.
 */
export function placeAfter(current: string[], id: string, original: string[]): string[] {
  const rest = current.filter((x) => x !== id);
  const before = original.slice(0, original.indexOf(id)).reverse();
  const anchor = before.find((x) => rest.includes(x));
  const at = anchor ? rest.indexOf(anchor) + 1 : 0;
  return [...rest.slice(0, at), id, ...rest.slice(at)];
}

/** "Chapter 2: The Race, Scene 3" for naming the automatic copy. */
function partLabel(chapters: DraftSnapshot['chapters'], chapterId: string, sceneId?: string) {
  const chapter = chapters.find((c) => c.id === chapterId)!;
  const n = chapterNumbers(chapters).get(chapterId);
  const title = cleanTitle(chapter.title);
  const name = n
    ? title
      ? `Chapter ${n}: ${title}`
      : `Chapter ${n}`
    : title || 'an untitled chapter';
  if (!sceneId) return name;
  const i = chapter.scenes.findIndex((s) => s.id === sceneId);
  const scene = cleanTitle(chapter.scenes[i]!.title);
  return `${name}, ${scene ? `“${scene}”` : `Scene ${i + 1}`}`;
}

function parseSnapshot(s: string): DraftSnapshot {
  try {
    return draftSnapshotSchema.parse(JSON.parse(s));
  } catch {
    return { title: '', chapters: [] };
  }
}
