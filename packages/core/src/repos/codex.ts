import { newId, now, type Db } from '../db/database.js';
import { ConflictError, NotFoundError } from '../errors.js';
import type { CreateRelationInput, TemplateInput, UpdateEntryInput } from '../shared/schemas.js';
import { createEntryInput, type CreateEntryInput } from '../shared/schemas.js';
import type { Entry, EntryShape, EntryTemplate, FieldDef, Relation } from '../shared/types.js';
import { indexSearch, removeSearch } from './search.js';

interface TemplateRow {
  type: string;
  label: string;
  plural: string;
  shape: string;
  fields: string;
  nestable: number;
  position: number;
  built_in: number;
}
interface EntryRow {
  id: string;
  type: string;
  name: string;
  aliases: string;
  summary: string;
  fields: string;
  image: string | null;
  tags: string;
  parent_id: string | null;
  created_at: string;
  updated_at: string;
}
interface RelationRow {
  id: string;
  from_id: string;
  to_id: string;
  label: string;
  created_at: string;
}

const toTemplate = (r: TemplateRow): EntryTemplate => ({
  type: r.type,
  label: r.label,
  plural: r.plural,
  shape: r.shape as EntryShape,
  fields: JSON.parse(r.fields) as FieldDef[],
  nestable: r.nestable === 1,
  position: r.position,
  builtIn: r.built_in === 1,
});

const toEntry = (r: EntryRow): Entry => ({
  id: r.id,
  type: r.type,
  name: r.name,
  aliases: JSON.parse(r.aliases),
  summary: r.summary,
  fields: JSON.parse(r.fields),
  image: r.image,
  tags: JSON.parse(r.tags),
  parentId: r.parent_id,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

const toRelation = (r: RelationRow): Relation => ({
  id: r.id,
  fromId: r.from_id,
  toId: r.to_id,
  label: r.label,
  createdAt: r.created_at,
});

/** Text of every field value, so search finds entries by anything written in them. */
function searchBody(e: Entry): string {
  const strings: string[] = [];
  const collect = (v: unknown) => {
    if (typeof v === 'string') strings.push(v);
    else if (typeof v === 'number') strings.push(String(v));
    else if (Array.isArray(v)) v.forEach(collect);
    else if (v && typeof v === 'object') Object.values(v).forEach(collect);
  };
  collect(e.fields);
  return [e.aliases.join(' '), e.summary, e.tags.join(' '), ...strings].join('\n');
}

export interface EntryListOptions {
  type?: string;
  parentId?: string | null;
}

export class CodexRepo {
  constructor(private db: Db) {}

  /** Rebuild the search index for every entry (after an import). */
  reindexSearch() {
    for (const e of this.entries()) indexSearch(this.db, 'entry', e.id, e.name, searchBody(e));
  }

  // Templates

  templates(): EntryTemplate[] {
    return this.db
      .all<TemplateRow>('SELECT * FROM entry_template ORDER BY position')
      .map(toTemplate);
  }

  getTemplate(type: string): EntryTemplate {
    const row = this.db.get<TemplateRow>('SELECT * FROM entry_template WHERE type = ?', [type]);
    if (!row) throw new NotFoundError('Entry type');
    return toTemplate(row);
  }

  seedTemplates(templates: EntryTemplate[]) {
    this.db.tx(() => {
      for (const t of templates) this.insertTemplate(t, t.position, t.builtIn);
    });
  }

  createTemplate(input: TemplateInput): EntryTemplate {
    if (this.db.get('SELECT 1 FROM entry_template WHERE type = ?', [input.type])) {
      throw new ConflictError(`An entry type called "${input.type}" already exists`);
    }
    const row = this.db.get<{ max: number | null }>(
      'SELECT MAX(position) AS max FROM entry_template',
    );
    this.insertTemplate(input, (row?.max ?? -1) + 1, false);
    return this.getTemplate(input.type);
  }

  /** Update a template. Renaming `type` moves its entries along with it. */
  updateTemplate(type: string, input: TemplateInput): EntryTemplate {
    this.getTemplate(type);
    if (
      input.type !== type &&
      this.db.get('SELECT 1 FROM entry_template WHERE type = ?', [input.type])
    ) {
      throw new ConflictError(`An entry type called "${input.type}" already exists`);
    }
    this.db.run(
      `UPDATE entry_template SET type = ?, label = ?, plural = ?, shape = ?, fields = ?, nestable = ? WHERE type = ?`,
      [
        input.type,
        input.label,
        input.plural,
        input.shape,
        JSON.stringify(input.fields),
        input.nestable ? 1 : 0,
        type,
      ],
    );
    return this.getTemplate(input.type);
  }

  deleteTemplate(type: string) {
    const used = this.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM entry WHERE type = ?', [
      type,
    ])!;
    if (used.n > 0) {
      throw new ConflictError(`Move or delete the ${used.n} entries of this type first`);
    }
    if (this.db.run('DELETE FROM entry_template WHERE type = ?', [type]).changes === 0) {
      throw new NotFoundError('Entry type');
    }
  }

  reorderTemplates(types: string[]) {
    this.db.tx(() =>
      types.forEach((t, i) =>
        this.db.run('UPDATE entry_template SET position = ? WHERE type = ?', [i, t]),
      ),
    );
  }

  private insertTemplate(t: TemplateInput, position: number, builtIn: boolean) {
    this.db.run(
      `INSERT INTO entry_template (type, label, plural, shape, fields, nestable, position, built_in)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        t.type,
        t.label,
        t.plural,
        t.shape,
        JSON.stringify(t.fields),
        t.nestable ? 1 : 0,
        position,
        builtIn ? 1 : 0,
      ],
    );
  }

  // Entries

  entries(opts: EntryListOptions = {}): Entry[] {
    const where: string[] = [];
    const params: Record<string, string> = {};
    if (opts.type) {
      where.push('type = :type');
      params.type = opts.type;
    }
    if (opts.parentId !== undefined) {
      where.push(opts.parentId === null ? 'parent_id IS NULL' : 'parent_id = :parent');
      if (opts.parentId) params.parent = opts.parentId;
    }
    const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
    return this.db
      .all<EntryRow>(`SELECT * FROM entry ${clause} ORDER BY name COLLATE NOCASE`, params)
      .map(toEntry);
  }

  getEntry(id: string): Entry {
    const row = this.db.get<EntryRow>('SELECT * FROM entry WHERE id = ?', [id]);
    if (!row) throw new NotFoundError('Entry');
    return toEntry(row);
  }

  createEntry(raw: CreateEntryInput): Entry {
    const input = createEntryInput.parse(raw);
    this.getTemplate(input.type);
    if (input.parentId) this.getEntry(input.parentId);
    const id = newId();
    const t = now();
    this.db.tx(() => {
      this.db.run(
        `INSERT INTO entry (id, type, name, aliases, summary, fields, tags, parent_id, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          input.type,
          input.name,
          JSON.stringify(input.aliases),
          input.summary,
          JSON.stringify(input.fields),
          JSON.stringify(input.tags),
          input.parentId,
          t,
          t,
        ],
      );
      const entry = this.getEntry(id);
      indexSearch(this.db, 'entry', id, entry.name, searchBody(entry));
    });
    return this.getEntry(id);
  }

  updateEntry(id: string, input: UpdateEntryInput): Entry {
    return this.db.tx(() => {
      const current = this.getEntry(id);
      if (input.fieldsPatch) {
        // Merge into what is stored, so editors changing different fields never undo each other.
        const merged = { ...(input.fields ?? current.fields) };
        for (const [k, v] of Object.entries(input.fieldsPatch)) {
          if (v === null) delete merged[k];
          else merged[k] = v;
        }
        input = { ...input, fields: merged };
      }
      if (input.type) this.getTemplate(input.type);
      if (input.parentId) {
        if (input.parentId === id || this.isDescendant(input.parentId, id)) {
          throw new ConflictError('An entry cannot be placed inside itself');
        }
        this.getEntry(input.parentId);
      }
      const values: Record<string, string | null | undefined> = {
        type: input.type,
        name: input.name,
        aliases: input.aliases && JSON.stringify(input.aliases),
        summary: input.summary,
        fields: input.fields && JSON.stringify(input.fields),
        tags: input.tags && JSON.stringify(input.tags),
        parent_id: input.parentId,
        image: input.image,
      };
      const entries = Object.entries(values).filter(([, v]) => v !== undefined) as [
        string,
        string | null,
      ][];
      this.db.run(
        `UPDATE entry SET ${[...entries.map(([k]) => `${k} = ?`), 'updated_at = ?'].join(', ')} WHERE id = ?`,
        [...entries.map(([, v]) => v), now(), id],
      );
      const entry = this.getEntry(id);
      indexSearch(this.db, 'entry', id, entry.name, searchBody(entry));
      return entry;
    });
  }

  deleteEntry(id: string) {
    this.db.tx(() => {
      removeSearch(this.db, 'entry', id);
      if (this.db.run('DELETE FROM entry WHERE id = ?', [id]).changes === 0)
        throw new NotFoundError('Entry');
    });
  }

  /** Is `id` somewhere below `ancestorId` in the nesting tree? */
  private isDescendant(id: string, ancestorId: string): boolean {
    const row = this.db.get<{ found: number }>(
      `WITH RECURSIVE up(id, parent_id) AS (
         SELECT id, parent_id FROM entry WHERE id = ?
         UNION ALL SELECT e.id, e.parent_id FROM entry e JOIN up ON e.id = up.parent_id
       ) SELECT 1 AS found FROM up WHERE id = ? LIMIT 1`,
      [id, ancestorId],
    );
    return !!row;
  }

  // Relations

  relationsFor(entryId: string): Relation[] {
    return this.db
      .all<RelationRow>(
        'SELECT * FROM relation WHERE from_id = ? OR to_id = ? ORDER BY created_at',
        [entryId, entryId],
      )
      .map(toRelation);
  }

  createRelation(input: CreateRelationInput): Relation {
    if (input.fromId === input.toId) throw new ConflictError('An entry cannot relate to itself');
    this.getEntry(input.fromId);
    this.getEntry(input.toId);
    const id = newId();
    this.db.run(
      'INSERT INTO relation (id, from_id, to_id, label, created_at) VALUES (?, ?, ?, ?, ?)',
      [id, input.fromId, input.toId, input.label, now()],
    );
    return toRelation(this.db.get<RelationRow>('SELECT * FROM relation WHERE id = ?', [id])!);
  }

  deleteRelation(id: string) {
    if (this.db.run('DELETE FROM relation WHERE id = ?', [id]).changes === 0)
      throw new NotFoundError('Relation');
  }

  // Mentions (which scenes an entry appears in)

  setMentions(sceneId: string, counts: Record<string, number>) {
    this.db.tx(() => {
      this.db.run('DELETE FROM mention WHERE scene_id = ?', [sceneId]);
      for (const [entryId, count] of Object.entries(counts)) {
        if (count > 0 && this.db.get('SELECT 1 FROM entry WHERE id = ?', [entryId])) {
          this.db.run('INSERT INTO mention (scene_id, entry_id, count) VALUES (?, ?, ?)', [
            sceneId,
            entryId,
            count,
          ]);
        }
      }
    });
  }

  appearances(entryId: string): {
    sceneId: string;
    sceneTitle: string;
    chapterTitle: string;
    bookTitle: string;
    count: number;
  }[] {
    return this.db.all(
      `SELECT s.id AS sceneId, s.title AS sceneTitle, c.title AS chapterTitle, b.title AS bookTitle, m.count AS count
       FROM mention m
       JOIN scene s ON s.id = m.scene_id
       JOIN chapter c ON c.id = s.chapter_id
       JOIN book b ON b.id = c.book_id
       WHERE m.entry_id = ?
       ORDER BY b.position, c.position, s.position`,
      [entryId],
    );
  }
}
