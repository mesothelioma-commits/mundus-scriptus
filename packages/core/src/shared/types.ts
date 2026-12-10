/** Domain types shared by core, server and UI. All timestamps are ISO-8601 UTC strings. */

import type { BookDetails, BookLayout } from './book.js';

export type Genre = 'fantasy' | 'scifi' | 'modern' | 'blank';

export interface World {
  id: string;
  name: string;
  genre: Genre;
  createdAt: string;
}

export interface WorldSummary {
  name: string;
  path: string;
  genre: Genre | null;
  lastOpened: string;
}

export interface Book {
  id: string;
  title: string;
  position: number;
  synopsis: string;
  wordGoal: number | null;
  deadline: string | null;
  /** How the writing space is laid out for this book. */
  layout: BookLayout;
  /** Title page, copyright page, front and back matter, used by exports. */
  details: BookDetails;
  createdAt: string;
  updatedAt: string;
}

export interface Chapter {
  id: string;
  bookId: string;
  /** What the writer called it; may be empty. The app adds "Chapter N" itself. */
  title: string;
  position: number;
  /** False for a prologue, interlude and the like: skipped when numbering. */
  numbered: boolean;
  createdAt: string;
  updatedAt: string;
}

export type SceneStatus = 'idea' | 'draft' | 'revised' | 'final';

export interface SceneMeta {
  id: string;
  chapterId: string;
  title: string;
  position: number;
  status: SceneStatus;
  povEntryId: string | null;
  synopsis: string;
  wordCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface Scene extends SceneMeta {
  /** TipTap/ProseMirror document as JSON, or null for an empty scene. */
  content: unknown;
  /**
   * Fingerprint of `content`, from the server. A save that sends it back as `baseContentHash`
   * is refused if the text was changed elsewhere (another device) in the meantime.
   */
  contentHash?: string;
}

/** A note on a passage of a scene. The passage carries a `comment` mark with the same id. */
export interface Comment {
  id: string;
  sceneId: string;
  /** The text that was selected, as it read when the comment was made. */
  quote: string;
  body: string;
  resolved: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface BinderChapter extends Chapter {
  scenes: SceneMeta[];
}

export interface BinderBook extends Book {
  chapters: BinderChapter[];
}

export type FieldKind = 'text' | 'longtext' | 'number' | 'select' | 'entry' | 'entries' | 'list';

export interface FieldDef {
  key: string;
  label: string;
  kind: FieldKind;
  /** Choices for `select`. */
  options?: string[];
  /** Restrict `entry`/`entries` pickers to one entry type. */
  entryType?: string;
  help?: string;
}

/** How an entry type's image is drawn: the shape tells you the type at a glance. */
export type EntryShape = 'circle' | 'square' | 'diamond' | 'hexagon' | 'shield' | 'star';

export interface EntryTemplate {
  type: string;
  label: string;
  plural: string;
  shape: EntryShape;
  fields: FieldDef[];
  /** Entries of this type can nest under another entry (e.g. city in region). */
  nestable: boolean;
  position: number;
  builtIn: boolean;
}

export interface Entry {
  id: string;
  type: string;
  name: string;
  aliases: string[];
  summary: string;
  fields: Record<string, unknown>;
  image: string | null;
  tags: string[];
  parentId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Relation {
  id: string;
  fromId: string;
  toId: string;
  label: string;
  createdAt: string;
}

export interface CurrentWorld {
  world: World;
  path: string;
}

export interface DayWords {
  date: string;
  words: number;
}

export interface GoalsSummary {
  dailyGoal: number | null;
  today: DayWords;
  /** The last `days` days, oldest first, including days with no writing. */
  history: DayWords[];
  /** Consecutive days up to today (or yesterday) with at least one word written. */
  streak: number;
}

export const PIN_ICONS = [
  'pin',
  'city',
  'castle',
  'village',
  'ruin',
  'mountain',
  'forest',
  'water',
  'port',
  'temple',
  'battle',
  'star',
] as const;
export type PinIcon = (typeof PIN_ICONS)[number];
/** Pin colors are theme tokens, so pins follow the active theme. */
export const PIN_COLORS = ['accent', 'ink', 'detect', 'danger', 'success', 'warning'] as const;
export type PinColor = (typeof PIN_COLORS)[number];

export interface WorldMap {
  id: string;
  name: string;
  image: string;
  width: number;
  height: number;
  entryId: string | null;
  position: number;
  createdAt: string;
  updatedAt: string;
}

export interface MapPin {
  id: string;
  mapId: string;
  entryId: string | null;
  childMapId: string | null;
  label: string;
  note: string;
  /** Image pixel coordinates, origin top-left. */
  x: number;
  y: number;
  icon: PinIcon;
  color: PinColor;
  layer: string;
  createdAt: string;
  updatedAt: string;
}
