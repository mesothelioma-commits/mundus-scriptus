import type { Db } from '../db/database.js';

export type SearchKind = 'entry' | 'scene';

export interface SearchHit {
  kind: SearchKind;
  id: string;
  title: string;
  /** Matched text with the hits wrapped in [[ and ]]. */
  snippet: string;
}

export function indexSearch(db: Db, kind: SearchKind, id: string, title: string, body: string) {
  db.run('DELETE FROM search WHERE kind = ? AND ref_id = ?', [kind, id]);
  db.run('INSERT INTO search (kind, ref_id, title, body) VALUES (?, ?, ?, ?)', [
    kind,
    id,
    title,
    body,
  ]);
}

export function removeSearch(db: Db, kind: SearchKind, id: string) {
  db.run('DELETE FROM search WHERE kind = ? AND ref_id = ?', [kind, id]);
}

/** Turn what the user typed into a safe FTS5 prefix query: every word must match. */
export function toFtsQuery(input: string): string | null {
  const words = input.match(/[\p{L}\p{N}]+/gu);
  if (!words?.length) return null;
  return words.map((w) => `"${w}"*`).join(' ');
}

export function search(
  db: Db,
  query: string,
  opts: { kind?: SearchKind; limit?: number } = {},
): SearchHit[] {
  const fts = toFtsQuery(query);
  if (!fts) return [];
  const kindFilter = opts.kind ? 'AND kind = :kind' : '';
  return db
    .all<{ kind: SearchKind; ref_id: string; title: string; snippet: string }>(
      `SELECT kind, ref_id, title, snippet(search, 3, '[[', ']]', '…', 12) AS snippet
       FROM search WHERE search MATCH :q ${kindFilter}
       ORDER BY bm25(search, 0, 0, 8, 1) LIMIT :limit`,
      { q: fts, limit: opts.limit ?? 30, ...(opts.kind ? { kind: opts.kind } : {}) },
    )
    .map((r) => ({ kind: r.kind, id: r.ref_id, title: r.title, snippet: r.snippet }));
}
