import { newId, now, type Db } from '../db/database.js';
import { ConflictError, NotFoundError } from '../errors.js';
import {
  BRAINSTORM_DATA,
  createBrainstormInput,
  parseBrainstormData,
  type Brainstorm,
  type BrainstormKind,
  type CreateBrainstormInput,
  type UpdateBrainstormInput,
} from '../shared/brainstorm/schemas.js';

interface BrainstormRow {
  id: string;
  kind: BrainstormKind;
  title: string;
  subject_id: string | null;
  data: string;
  position: number;
  created_at: string;
  updated_at: string;
}

function toBrainstorm(r: BrainstormRow): Brainstorm {
  let raw: unknown = {};
  try {
    raw = JSON.parse(r.data);
  } catch {
    // Unreadable data loads as empty rather than hiding the brainstorm.
  }
  return {
    id: r.id,
    kind: r.kind,
    title: r.title,
    subjectId: r.subject_id,
    data: parseBrainstormData(r.kind, raw),
    position: r.position,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

/**
 * Brainstorms: idea boards, character workshops, book structures and scene cards. They point
 * at what they are about (subject) without a foreign key, so deleting a character, book or
 * scene never deletes the thinking done about it; scene cards whose scene is gone become
 * loose ideas again.
 */
export class BrainstormRepo {
  constructor(private db: Db) {}

  list(filter: { kind?: BrainstormKind; subjectId?: string } = {}): Brainstorm[] {
    this.releaseLostScenes();
    const where: string[] = [];
    const params: string[] = [];
    if (filter.kind) {
      where.push('kind = ?');
      params.push(filter.kind);
    }
    if (filter.subjectId) {
      where.push('subject_id = ?');
      params.push(filter.subjectId);
    }
    return this.db
      .all<BrainstormRow>(
        `SELECT * FROM brainstorm ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
         ORDER BY position, created_at`,
        params,
      )
      .map(toBrainstorm);
  }

  get(id: string): Brainstorm {
    const row = this.db.get<BrainstormRow>('SELECT * FROM brainstorm WHERE id = ?', [id]);
    if (!row) throw new NotFoundError('Brainstorm');
    return toBrainstorm(row);
  }

  create(input: CreateBrainstormInput): Brainstorm {
    const i = createBrainstormInput.parse(input);
    const id = i.id ?? newId();
    if (this.db.get('SELECT 1 FROM brainstorm WHERE id = ?', [id]))
      throw new ConflictError('That brainstorm already exists');
    const data = BRAINSTORM_DATA[i.kind].parse(i.data ?? {});
    const position =
      this.db.get<{ n: number }>(
        'SELECT COALESCE(MAX(position), -1) + 1 AS n FROM brainstorm WHERE kind = ?',
        [i.kind],
      )?.n ?? 0;
    const t = now();
    this.db.run(
      `INSERT INTO brainstorm (id, kind, title, subject_id, data, position, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, i.kind, i.title, i.subjectId, JSON.stringify(data), position, t, t],
    );
    return this.get(id);
  }

  /**
   * Change a brainstorm. Data changes merge key by key into what is stored, so two views
   * editing different parts never undo each other. The result must still fit the kind.
   */
  update(id: string, input: UpdateBrainstormInput): Brainstorm {
    return this.db.tx(() => {
      const current = this.get(id);
      let data = current.data as Record<string, unknown>;
      if (input.dataPatch) {
        data = { ...data };
        for (const [k, v] of Object.entries(input.dataPatch)) {
          if (v === null) delete data[k];
          else data[k] = v;
        }
        // Throws (a 400 from the API) when the patch doesn't fit, rather than storing junk.
        data = BRAINSTORM_DATA[current.kind].parse(data) as Record<string, unknown>;
      }
      this.db.run(
        'UPDATE brainstorm SET title = ?, subject_id = ?, data = ?, updated_at = ? WHERE id = ?',
        [
          input.title ?? current.title,
          input.subjectId !== undefined ? input.subjectId : current.subjectId,
          JSON.stringify(data),
          now(),
          id,
        ],
      );
      return this.get(id);
    });
  }

  delete(id: string) {
    this.get(id);
    this.db.run('DELETE FROM brainstorm WHERE id = ?', [id]);
  }

  /** Scene cards whose scene or chapter was deleted become loose ideas. */
  private releaseLostScenes() {
    this.db.run(
      `UPDATE brainstorm SET subject_id = NULL
       WHERE kind = 'scene' AND subject_id IS NOT NULL
         AND subject_id NOT IN (SELECT id FROM scene)
         AND subject_id NOT IN (SELECT id FROM chapter)`,
    );
  }
}
