import { existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { MIGRATIONS } from './migrations.js';

type Params = Record<string, SQLInputValue> | SQLInputValue[];

/**
 * Thin wrapper over node:sqlite. All SQL in the app goes through here, so a future
 * Postgres adapter only needs to reimplement this class and the repositories.
 */
export class Db {
  readonly raw: DatabaseSync;
  private depth = 0;

  constructor(private readonly file: string) {
    this.raw = new DatabaseSync(file);
    this.raw.exec(
      'PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 3000;',
    );
    this.migrate();
  }

  all<T>(sql: string, params: Params = {}): T[] {
    const stmt = this.raw.prepare(sql);
    return (Array.isArray(params) ? stmt.all(...params) : stmt.all(params)) as T[];
  }

  get<T>(sql: string, params: Params = {}): T | undefined {
    const stmt = this.raw.prepare(sql);
    return (Array.isArray(params) ? stmt.get(...params) : stmt.get(params)) as T | undefined;
  }

  run(sql: string, params: Params = {}): { changes: number } {
    const stmt = this.raw.prepare(sql);
    const res = Array.isArray(params) ? stmt.run(...params) : stmt.run(params);
    return { changes: Number(res.changes) };
  }

  /** Run `fn` in a transaction. Nested calls join the outer transaction. */
  tx<T>(fn: () => T): T {
    if (this.depth > 0) return fn();
    this.depth++;
    this.raw.exec('BEGIN');
    try {
      const out = fn();
      this.raw.exec('COMMIT');
      return out;
    } catch (err) {
      this.raw.exec('ROLLBACK');
      throw err;
    } finally {
      this.depth--;
    }
  }

  close() {
    if (this.raw.isOpen) this.raw.close();
  }

  private migrate() {
    const { user_version: current } = this.get<{ user_version: number }>('PRAGMA user_version')!;
    if (current > MIGRATIONS.length) {
      throw new Error(
        `This world was saved by a newer version of the app (schema ${current}). Update the app to open it.`,
      );
    }
    // A world made by an older version is about to change shape: keep a copy as it was first.
    if (current > 0 && current < MIGRATIONS.length) this.backupBeforeUpgrade(current);
    for (let v = current; v < MIGRATIONS.length; v++) {
      this.tx(() => {
        this.raw.exec(MIGRATIONS[v]!);
        this.raw.exec(`PRAGMA user_version = ${v + 1}`);
      });
    }
  }

  /**
   * Snapshot the database to `backups/` next to it before migrating. VACUUM INTO writes a
   * complete, consistent copy (WAL included) that opens on its own as a world.sqlite.
   */
  private backupBeforeUpgrade(from: number) {
    if (this.file === ':memory:' || !existsSync(this.file)) return;
    const dir = join(dirname(this.file), 'backups');
    mkdirSync(dir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const target = join(dir, `world-before-update-schema${from}-${stamp}.sqlite`);
    this.raw.prepare('VACUUM INTO ?').run(target);
  }
}

export const now = () => new Date().toISOString();
export const newId = () => crypto.randomUUID();
