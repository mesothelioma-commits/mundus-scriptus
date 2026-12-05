import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import JSZip from 'jszip';
import type { SQLInputValue } from 'node:sqlite';
import { MIGRATIONS } from '../db/migrations.js';
import { ConflictError } from '../errors.js';
import { genreSchema } from '../shared/schemas.js';
import { createWorld, type WorldHandle } from '../world/world.js';

/**
 * A `.worldzip` is a portable copy of a whole world:
 *   world.json   every table as readable JSON (the source of truth for import)
 *   assets/      every image the world uses
 * Importing always creates a new world, so it can never overwrite existing work.
 */

export const ARCHIVE_FORMAT = 'mundus-scriptus-world';
/** Archives exported before the app was renamed from Worldbuilder. */
const OLD_ARCHIVE_FORMATS = ['worldbuilder-world'];
const ASSET_NAME = /^[0-9a-f-]{36}\.(png|jpg|webp|gif)$/;

/** Tables in an order that satisfies foreign keys on insert. */
const TABLES = [
  'world',
  'entry_template',
  'entry',
  'book',
  'chapter',
  'scene',
  'comment',
  'book_draft',
  'relation',
  'mention',
  'writing_day',
  'map',
  'map_pin',
  'calendar',
  'world_data',
  'brainstorm',
];

type Row = Record<string, SQLInputValue>;

interface ArchiveJson {
  format: string;
  schemaVersion: number;
  exportedAt: string;
  tables: Record<string, Row[]>;
}

export async function exportWorld(world: WorldHandle): Promise<Buffer> {
  const tables: Record<string, Row[]> = {};
  for (const t of TABLES) tables[t] = world.db.all<Row>(`SELECT * FROM ${t}`);
  const json: ArchiveJson = {
    format: ARCHIVE_FORMAT,
    schemaVersion: MIGRATIONS.length,
    exportedAt: new Date().toISOString(),
    tables,
  };
  const zip = new JSZip();
  zip.file('world.json', JSON.stringify(json, null, 1));
  if (existsSync(world.assetsDir)) {
    for (const name of readdirSync(world.assetsDir)) {
      if (ASSET_NAME.test(name))
        zip.file(`assets/${name}`, readFileSync(join(world.assetsDir, name)));
    }
  }
  return zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
}

/** Restore a `.worldzip` as a new world folder inside `parentDir`. */
export async function importWorld(
  parentDir: string,
  data: Buffer | Uint8Array,
): Promise<WorldHandle> {
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(data);
  } catch {
    throw new ConflictError('That file is not a world archive.');
  }
  const file = zip.file('world.json');
  if (!file) throw new ConflictError('That file is not a world archive (world.json is missing).');
  let json: ArchiveJson;
  try {
    json = JSON.parse(await file.async('string'));
  } catch {
    throw new ConflictError('The world archive is damaged.');
  }
  if (json.format !== ARCHIVE_FORMAT && !OLD_ARCHIVE_FORMATS.includes(json.format))
    throw new ConflictError('That file is not a world archive.');
  if (json.schemaVersion > MIGRATIONS.length) {
    throw new ConflictError(
      'This world was exported by a newer version of the app. Update the app to import it.',
    );
  }
  const worldRow = json.tables.world?.[0];
  const name =
    typeof worldRow?.name === 'string' && worldRow.name.trim() ? worldRow.name : 'Imported world';
  const genre = genreSchema.safeParse(worldRow?.genre).success
    ? (worldRow!.genre as 'fantasy')
    : 'blank';

  const world = createWorld(parentDir, { name, genre }, { seed: false });
  try {
    const db = world.db;
    db.raw.exec('PRAGMA foreign_keys = OFF');
    db.tx(() => {
      db.run('DELETE FROM world');
      for (const table of TABLES) {
        const rows = json.tables[table] ?? [];
        if (!rows.length) continue;
        // Only copy columns this version knows; newer-only columns keep their defaults.
        const known = new Set(
          db.all<{ name: string }>(`PRAGMA table_info(${table})`).map((c) => c.name),
        );
        for (const row of rows) {
          const cols = Object.keys(row).filter((c) => known.has(c));
          if (!cols.length) continue;
          db.run(
            `INSERT OR REPLACE INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`,
            cols.map((c) => normalize(row[c])),
          );
        }
      }
    });
    db.raw.exec('PRAGMA foreign_keys = ON');
    const problems = db.all('PRAGMA foreign_key_check');
    if (problems.length)
      throw new ConflictError('The world archive has broken links between its parts.');

    // Images
    for (const entry of Object.values(zip.files)) {
      const m = entry.name.match(/^assets\/([^/]+)$/);
      if (!entry.dir && m && ASSET_NAME.test(m[1]!)) {
        writeFileSync(join(world.assetsDir, m[1]!), await entry.async('nodebuffer'));
      }
    }

    rebuildSearch(world);
    world.indexMentions();
    world.addStandardFields();
    return world;
  } catch (err) {
    world.close();
    throw err;
  }
}

function normalize(v: unknown): SQLInputValue {
  if (v === null || v === undefined) return null;
  if (typeof v === 'number' || typeof v === 'string' || typeof v === 'bigint') return v;
  if (typeof v === 'boolean') return v ? 1 : 0;
  return JSON.stringify(v);
}

/** The search index isn't exported; rebuild it from entries and scenes. */
function rebuildSearch(world: WorldHandle) {
  world.db.run('DELETE FROM search');
  world.codex.reindexSearch();
  world.manuscript.reindexSearch();
}
