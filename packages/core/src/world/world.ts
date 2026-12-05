import { existsSync, mkdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { Db, newId, now } from '../db/database.js';
import { NotFoundError } from '../errors.js';
import { CodexRepo } from '../repos/codex.js';
import { GoalsRepo } from '../repos/goals.js';
import { MagicRepo } from '../repos/magic.js';
import { MapsRepo } from '../repos/maps.js';
import { TimelineRepo } from '../repos/timeline.js';
import { EconomyRepo } from '../repos/economy.js';
import { GovernmentRepo } from '../repos/government.js';
import { SettlementRepo } from '../repos/settlement.js';
import { TechnologyRepo } from '../repos/technology.js';
import { ManuscriptRepo } from '../repos/manuscript.js';
import { CommentsRepo } from '../repos/comments.js';
import { DraftsRepo } from '../repos/drafts.js';
import { FactionsRepo } from '../repos/factions.js';
import { FamilyRepo } from '../repos/family.js';
import { BrainstormRepo } from '../repos/brainstorm.js';
import { search, type SearchHit, type SearchKind } from '../repos/search.js';
import {
  genrePack,
  STANDARD_FIELDS,
  STANDARD_FIELDS_ADDED,
  STANDARD_FIELDS_VERSION,
} from '../shared/genres.js';
import {
  ARC_FIELD,
  CORE_LINKS,
  appendText,
  joinArc,
  type Brainstorm,
  type CoreKey,
} from '../shared/brainstorm/index.js';
import { worldToolsSchema, type WorldTools } from '../shared/tools.js';
import { worldHighlightsSchema, type WorldHighlights } from '../shared/highlights.js';
import type { FieldDef } from '../shared/types.js';
import { createNameMatcher, sceneMentions } from '../shared/text/names.js';
import type { CreateWorldInput } from '../shared/schemas.js';
import type { Genre, World } from '../shared/types.js';

export const WORLD_EXT = '.world';
interface SceneTextRow {
  id: string;
  content: string | null;
  text: string;
}
const DB_FILE = 'world.sqlite';

/**
 * An open world: a folder `<Name>.world/` holding `world.sqlite` and an `assets/` folder.
 * Copying the folder is a complete backup.
 */
export class WorldHandle {
  readonly db: Db;
  readonly manuscript: ManuscriptRepo;
  readonly codex: CodexRepo;
  readonly goals: GoalsRepo;
  readonly magic: MagicRepo;
  readonly maps: MapsRepo;
  readonly timeline: TimelineRepo;
  readonly economy: EconomyRepo;
  readonly governments: GovernmentRepo;
  readonly settlements: SettlementRepo;
  readonly technology: TechnologyRepo;
  readonly comments: CommentsRepo;
  readonly drafts: DraftsRepo;
  readonly factions: FactionsRepo;
  readonly family: FamilyRepo;
  readonly brainstorms: BrainstormRepo;
  readonly assetsDir: string;

  /** Use `openWorld` or `createWorld` rather than constructing directly. */
  constructor(readonly dir: string) {
    this.db = new Db(join(dir, DB_FILE));
    this.manuscript = new ManuscriptRepo(this.db);
    this.codex = new CodexRepo(this.db);
    this.goals = new GoalsRepo(this.db);
    this.magic = new MagicRepo(this.db, this.codex);
    this.maps = new MapsRepo(this.db);
    this.timeline = new TimelineRepo(this.db, this.codex);
    this.economy = new EconomyRepo(this.db, this.codex);
    this.governments = new GovernmentRepo(this.db, this.codex);
    this.settlements = new SettlementRepo(this.db, this.codex);
    this.technology = new TechnologyRepo(this.db, this.codex);
    this.comments = new CommentsRepo(this.db);
    this.drafts = new DraftsRepo(this.db, this.manuscript);
    this.factions = new FactionsRepo(this.db, this.codex);
    this.family = new FamilyRepo(this.db, this.codex);
    this.brainstorms = new BrainstormRepo(this.db);
    this.assetsDir = join(dir, 'assets');
    mkdirSync(this.assetsDir, { recursive: true });
  }

  get world(): World {
    const row = this.db.get<{ id: string; name: string; genre: Genre; created_at: string }>(
      'SELECT * FROM world LIMIT 1',
    );
    if (!row) throw new NotFoundError('World record');
    return { id: row.id, name: row.name, genre: row.genre, createdAt: row.created_at };
  }

  rename(name: string): World {
    this.db.run('UPDATE world SET name = ?', [name]);
    return this.world;
  }

  /** Which tools this world uses. */
  get tools(): WorldTools {
    const row = this.db.get<{ value: string }>('SELECT value FROM world_data WHERE key = ?', [
      TOOLS_KEY,
    ]);
    try {
      return worldToolsSchema.parse(row ? JSON.parse(row.value) : {});
    } catch {
      return worldToolsSchema.parse({});
    }
  }

  setTools(tools: WorldTools): WorldTools {
    this.setData(TOOLS_KEY, worldToolsSchema.parse(tools));
    return this.tools;
  }

  /** How the manuscript marks codex names: per-type colors and switched-off names. */
  get highlights(): WorldHighlights {
    const row = this.db.get<{ value: string }>('SELECT value FROM world_data WHERE key = ?', [
      HIGHLIGHTS_KEY,
    ]);
    try {
      return worldHighlightsSchema.parse(row ? JSON.parse(row.value) : {});
    } catch {
      return worldHighlightsSchema.parse({});
    }
  }

  setHighlights(highlights: WorldHighlights): WorldHighlights {
    this.setData(HIGHLIGHTS_KEY, worldHighlightsSchema.parse(highlights));
    return this.highlights;
  }

  /**
   * Give built-in entry types the standard fields they are missing (worlds from before those
   * fields existed, like early "Blank" worlds whose characters had only Role and Description).
   * Runs once per world, so a field the writer later deletes stays deleted. Never removes or
   * changes an existing field, so no entry loses anything.
   */
  addStandardFields() {
    const row = this.db.get<{ value: string }>('SELECT value FROM world_data WHERE key = ?', [
      STANDARD_FIELDS_KEY,
    ]);
    // Older worlds stored `true` for the first upgrade.
    const raw: unknown = row ? JSON.parse(row.value) : 0;
    const done = raw === true ? 1 : typeof raw === 'number' ? raw : 0;
    if (done >= STANDARD_FIELDS_VERSION) return;
    this.db.tx(() => {
      for (const t of this.codex.templates()) {
        if (!t.builtIn) continue;
        let fields = t.fields;
        if (done < 1 && STANDARD_FIELDS[t.type])
          fields = mergeFields(fields, STANDARD_FIELDS[t.type]!);
        for (let v = Math.max(done + 1, 2); v <= STANDARD_FIELDS_VERSION; v++) {
          const added = STANDARD_FIELDS_ADDED[v]?.[t.type] ?? [];
          fields = insertStandard(fields, STANDARD_FIELDS[t.type] ?? [], added);
        }
        if (fields.length !== t.fields.length) this.codex.updateTemplate(t.type, { ...t, fields });
      }
      this.setData(STANDARD_FIELDS_KEY, STANDARD_FIELDS_VERSION);
    });
  }

  /**
   * Character workshop core answers now live in the character's own Codex fields. Copy any
   * written before that into the entry once: into an empty field, or after what is there.
   * The workshop keeps its copy, so nothing is ever lost.
   */
  linkWorkshopCore() {
    if (this.db.get('SELECT 1 FROM world_data WHERE key = ?', [WORKSHOP_LINK_KEY])) return;
    this.db.tx(() => {
      for (const w of this.brainstorms.list({ kind: 'character' })) {
        if (!w.subjectId) continue;
        let entry;
        try {
          entry = this.codex.getEntry(w.subjectId);
        } catch {
          continue;
        }
        const core = (w as Brainstorm<'character'>).data.core;
        const have = new Set(this.codex.getTemplate(entry.type).fields.map((f) => f.key));
        const patch: Record<string, string> = {};
        const add = (key: string, text: string) => {
          if (!have.has(key) || !text.trim()) return;
          const next = appendText(entry.fields[key], text);
          if (next !== (typeof entry.fields[key] === 'string' ? entry.fields[key].trim() : ''))
            patch[key] = next;
        };
        for (const [k, field] of Object.entries(CORE_LINKS)) add(field!, core[k as CoreKey]);
        add(ARC_FIELD, joinArc(core.arcFrom, core.arcTo));
        if (Object.keys(patch).length) this.codex.updateEntry(entry.id, { fieldsPatch: patch });
      }
      this.setData(WORKSHOP_LINK_KEY, true);
    });
  }

  private setData(key: string, value: unknown) {
    this.db.run(
      'INSERT INTO world_data (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
      [key, JSON.stringify(value)],
    );
  }

  search(query: string, opts?: { kind?: SearchKind; limit?: number }): SearchHit[] {
    return search(this.db, query, opts);
  }

  /**
   * Rebuild the "appears in" index for some scenes (or all of them): linked entries plus
   * names and aliases found in the text. Call after a scene is saved, or after entry names
   * change, since that changes what counts as a mention everywhere.
   */
  indexMentions(sceneIds?: string[]) {
    const matcher = createNameMatcher(this.codex.entries());
    const rows = sceneIds
      ? sceneIds
          .map((id) =>
            this.db.get<SceneTextRow>('SELECT id, content, text FROM scene WHERE id = ?', [id]),
          )
          .filter((r) => !!r)
      : this.db.all<SceneTextRow>('SELECT id, content, text FROM scene');
    this.db.tx(() => {
      for (const row of rows) {
        this.codex.setMentions(
          row.id,
          sceneMentions(row.content ? JSON.parse(row.content) : null, row.text, matcher),
        );
      }
    });
  }

  close() {
    this.db.close();
  }
}

/** A safe, readable folder name: drops characters Windows and macOS forbid. */
export function worldFolderName(name: string): string {
  const cleaned = name
    .normalize('NFKC')
    // eslint-disable-next-line no-control-regex
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[. ]+$/, '');
  return cleaned || 'Untitled world';
}

export function isWorldFolder(dir: string): boolean {
  return existsSync(join(dir, DB_FILE));
}

export function createWorld(
  parentDir: string,
  input: CreateWorldInput,
  opts: { seed?: boolean } = {},
): WorldHandle {
  mkdirSync(parentDir, { recursive: true });
  const base = worldFolderName(input.name);
  let dir = join(parentDir, base + WORLD_EXT);
  for (let n = 2; existsSync(dir); n++) dir = join(parentDir, `${base} ${n}${WORLD_EXT}`);
  mkdirSync(dir);

  const handle = new WorldHandle(dir);
  handle.db.tx(() => {
    handle.db.run('INSERT INTO world (id, name, genre, created_at) VALUES (?, ?, ?, ?)', [
      newId(),
      input.name,
      input.genre,
      now(),
    ]);
    if (opts.seed === false) return;
    handle.codex.seedTemplates(genrePack(input.genre));
    // Every world starts ready to write in.
    const book = handle.manuscript.createBook('Book one');
    const chapter = handle.manuscript.createChapter(book.id, '');
    handle.manuscript.createScene(chapter.id, '');
    // A new world already has every standard field.
    handle.addStandardFields();
    handle.linkWorkshopCore();
  });
  return handle;
}

export function openWorld(dir: string): WorldHandle {
  if (!existsSync(dir) || !statSync(dir).isDirectory() || !isWorldFolder(dir)) {
    throw new NotFoundError('World folder');
  }
  const handle = new WorldHandle(dir);
  handle.addStandardFields();
  handle.linkWorkshopCore();
  return handle;
}

const TOOLS_KEY = 'tools';
const HIGHLIGHTS_KEY = 'highlights';
const STANDARD_FIELDS_KEY = 'upgrade:standard-fields';
const WORKSHOP_LINK_KEY = 'upgrade:workshop-core-link';

/**
 * The standard fields in their usual order, keeping the world's own version of any it already
 * has. Fields the world added itself stay right after the field they followed.
 */
/**
 * Add the named standard fields a template is missing, each after the standard field just
 * before it (or at the end). Never touches the fields already there.
 */
export function insertStandard(
  existing: FieldDef[],
  standard: FieldDef[],
  keys: string[],
): FieldDef[] {
  const out = [...existing];
  for (const key of keys) {
    if (out.some((f) => f.key === key)) continue;
    const i = standard.findIndex((f) => f.key === key);
    const def = standard[i];
    if (!def) continue;
    let at = out.length;
    for (let j = i - 1; j >= 0; j--) {
      const k = out.findIndex((f) => f.key === standard[j]!.key);
      if (k >= 0) {
        at = k + 1;
        break;
      }
    }
    out.splice(at, 0, def);
  }
  return out;
}

export function mergeFields(existing: FieldDef[], standard: FieldDef[]): FieldDef[] {
  const have = new Map(existing.map((f) => [f.key, f]));
  const standardKeys = new Set(standard.map((f) => f.key));
  const out = standard.map((f) => have.get(f.key) ?? f);
  let anchor: string | null = null;
  for (const f of existing) {
    if (standardKeys.has(f.key)) {
      anchor = f.key;
      continue;
    }
    const at = anchor ? out.findIndex((x) => x.key === anchor) + 1 : 0;
    out.splice(at, 0, f);
    anchor = f.key;
  }
  return out;
}
