import { newId, now, type Db } from '../db/database.js';
import { ConflictError, NotFoundError } from '../errors.js';
import type { CreateCommentInput, UpdateCommentInput } from '../shared/schemas.js';
import type { Comment } from '../shared/types.js';

interface CommentRow {
  id: string;
  scene_id: string;
  quote: string;
  body: string;
  resolved: number;
  created_at: string;
  updated_at: string;
}

const toComment = (r: CommentRow): Comment => ({
  id: r.id,
  sceneId: r.scene_id,
  quote: r.quote,
  body: r.body,
  resolved: r.resolved !== 0,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

/** Comments on manuscript text. Deleting a scene deletes its comments. */
export class CommentsRepo {
  constructor(private db: Db) {}

  /** Comments in manuscript order (book, chapter, scene), oldest first within a scene. */
  list(sceneId?: string): Comment[] {
    const rows = this.db.all<CommentRow>(
      `SELECT k.* FROM comment k
         JOIN scene s ON s.id = k.scene_id
         JOIN chapter c ON c.id = s.chapter_id
         JOIN book b ON b.id = c.book_id
       ${sceneId ? 'WHERE k.scene_id = ?' : ''}
       ORDER BY b.position, c.position, s.position, k.created_at`,
      sceneId ? [sceneId] : [],
    );
    return rows.map(toComment);
  }

  get(id: string): Comment {
    const row = this.db.get<CommentRow>('SELECT * FROM comment WHERE id = ?', [id]);
    if (!row) throw new NotFoundError('Comment');
    return toComment(row);
  }

  create(input: CreateCommentInput): Comment {
    if (!this.db.get('SELECT 1 FROM scene WHERE id = ?', [input.sceneId]))
      throw new NotFoundError('Scene');
    const id = input.id ?? newId();
    if (this.db.get('SELECT 1 FROM comment WHERE id = ?', [id]))
      throw new ConflictError('That comment already exists');
    const t = now();
    this.db.run(
      'INSERT INTO comment (id, scene_id, quote, body, resolved, created_at, updated_at) VALUES (?, ?, ?, ?, 0, ?, ?)',
      [id, input.sceneId, input.quote, input.body, t, t],
    );
    return this.get(id);
  }

  update(id: string, input: UpdateCommentInput): Comment {
    const c = this.get(id);
    this.db.run('UPDATE comment SET body = ?, resolved = ?, updated_at = ? WHERE id = ?', [
      input.body ?? c.body,
      (input.resolved ?? c.resolved) ? 1 : 0,
      now(),
      id,
    ]);
    return this.get(id);
  }

  /** Delete a comment, and take its mark off the scene's text. */
  delete(id: string) {
    this.db.tx(() => {
      const comment = this.get(id);
      const row = this.db.get<{ content: string | null }>(
        'SELECT content FROM scene WHERE id = ?',
        [comment.sceneId],
      );
      if (row?.content) {
        const doc = JSON.parse(row.content) as PMNode;
        if (stripCommentMark(doc, id))
          this.db.run('UPDATE scene SET content = ? WHERE id = ?', [
            JSON.stringify(doc),
            comment.sceneId,
          ]);
      }
      this.db.run('DELETE FROM comment WHERE id = ?', [id]);
    });
  }
}

interface PMNode {
  marks?: { type: string; attrs?: Record<string, unknown> }[];
  content?: PMNode[];
}

/** Remove one comment's marks from a document in place. True if anything changed. */
export function stripCommentMark(node: PMNode, id: string): boolean {
  let changed = false;
  if (node.marks) {
    const kept = node.marks.filter((m) => !(m.type === 'comment' && m.attrs?.commentId === id));
    if (kept.length !== node.marks.length) {
      changed = true;
      if (kept.length) node.marks = kept;
      else delete node.marks;
    }
  }
  for (const child of node.content ?? []) changed = stripCommentMark(child, id) || changed;
  return changed;
}
