import { z } from 'zod';
import { bookLayoutSchema, updateBookDetailsInput } from './book.js';

/** Request validation shared by server (enforcement) and UI (forms). */

export const genreSchema = z.enum(['fantasy', 'scifi', 'modern', 'blank']);

const title = z.string().trim().min(1, 'Give it a name').max(200);
const id = z.string().min(1);
/** Chapters and scenes are numbered by the app, so their own titles are optional. */
const partTitle = z.string().trim().max(200);

export const createWorldInput = z.object({
  name: title,
  genre: genreSchema,
  /** Folder to create the world in. Defaults to the app's worlds folder. */
  parentDir: z.string().optional(),
});

export const openWorldInput = z.object({ path: z.string().min(1) });

export const createBookInput = z.object({ title });
export const updateBookInput = z
  .object({
    title,
    synopsis: z.string().max(10_000),
    wordGoal: z.number().int().positive().max(10_000_000).nullable(),
    deadline: z.string().date().nullable(),
    layout: bookLayoutSchema,
    /** Merged into the stored details: send only the fields that changed. */
    details: updateBookDetailsInput,
  })
  .partial();

export const createChapterInput = z.object({
  bookId: id,
  title: partTitle.default(''),
  numbered: z.boolean().optional(),
});
export const updateChapterInput = z
  .object({ title: partTitle, bookId: id, numbered: z.boolean() })
  .partial();

export const createCommentInput = z.object({
  /** The editor marks the text before saving, so it chooses the id. */
  id: z.string().uuid().optional(),
  sceneId: id,
  quote: z.string().max(2000).default(''),
  body: z.string().max(20_000).default(''),
});
export const updateCommentInput = z
  .object({ body: z.string().max(20_000), resolved: z.boolean() })
  .partial();
export type CreateCommentInput = z.infer<typeof createCommentInput>;
export type UpdateCommentInput = z.infer<typeof updateCommentInput>;

export const sceneStatusSchema = z.enum(['idea', 'draft', 'revised', 'final']);
export const createSceneInput = z.object({ chapterId: id, title: partTitle.default('') });
export const updateSceneInput = z
  .object({
    title: partTitle,
    chapterId: id,
    status: sceneStatusSchema,
    povEntryId: id.nullable(),
    synopsis: z.string().max(10_000),
    content: z.unknown(),
    /** Plain text of the content, for word counts, search and name detection. */
    text: z.string(),
  })
  .partial();

export const reorderInput = z.object({ ids: z.array(id).min(1) });

const fieldDef = z.object({
  key: z.string().regex(/^[a-z][a-zA-Z0-9_]*$/, 'Use letters, numbers and _ (start with a letter)'),
  label: z.string().trim().min(1).max(80),
  kind: z.enum(['text', 'longtext', 'number', 'select', 'entry', 'entries', 'list']),
  options: z.array(z.string()).optional(),
  entryType: z.string().optional(),
  help: z.string().optional(),
});

export const entryShapeSchema = z.enum([
  'circle',
  'square',
  'diamond',
  'hexagon',
  'shield',
  'star',
]);

export const templateInput = z.object({
  type: z.string().regex(/^[a-z][a-z0-9-]*$/, 'Use lowercase letters, numbers and dashes'),
  label: z.string().trim().min(1).max(60),
  plural: z.string().trim().min(1).max(60),
  shape: entryShapeSchema,
  fields: z.array(fieldDef),
  nestable: z.boolean(),
});

export const createEntryInput = z.object({
  type: z.string().min(1),
  name: title,
  aliases: z.array(z.string().trim().min(1)).default([]),
  summary: z.string().max(5_000).default(''),
  fields: z.record(z.string(), z.unknown()).default({}),
  tags: z.array(z.string().trim().min(1)).default([]),
  parentId: id.nullable().default(null),
});

export const updateEntryInput = z
  .object({
    type: z.string().min(1),
    name: title,
    aliases: z.array(z.string().trim().min(1)),
    summary: z.string().max(5_000),
    /** Replaces all fields. Prefer `fieldsPatch`, which is safe when two editors are open. */
    fields: z.record(z.string(), z.unknown()),
    /** Sets only these fields, keeping the rest; `null` clears a field. */
    fieldsPatch: z.record(z.string(), z.unknown()),
    tags: z.array(z.string().trim().min(1)),
    parentId: id.nullable(),
    image: z.string().nullable(),
  })
  .partial();

export const createRelationInput = z.object({
  fromId: id,
  toId: id,
  label: z.string().trim().min(1).max(80),
});

export type CreateWorldInput = z.infer<typeof createWorldInput>;
export type UpdateBookInput = z.infer<typeof updateBookInput>;
export type UpdateChapterInput = z.infer<typeof updateChapterInput>;
export type UpdateSceneInput = z.infer<typeof updateSceneInput>;
export type TemplateInput = z.infer<typeof templateInput>;
export type CreateEntryInput = z.input<typeof createEntryInput>;
export type UpdateEntryInput = z.infer<typeof updateEntryInput>;
export type CreateRelationInput = z.infer<typeof createRelationInput>;

const pinIcon = z.enum([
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
]);
const pinColor = z.enum(['accent', 'ink', 'detect', 'danger', 'success', 'warning']);

export const createMapInput = z.object({
  name: title,
  image: z.string().regex(/^[0-9a-f-]{36}\.(png|jpg|webp|gif)$/),
  width: z.number().int().positive().max(50_000),
  height: z.number().int().positive().max(50_000),
  entryId: id.nullable().default(null),
});
export const updateMapInput = z.object({ name: title, entryId: id.nullable() }).partial();

export const createPinInput = z.object({
  mapId: id,
  x: z.number().finite(),
  y: z.number().finite(),
  entryId: id.nullable().default(null),
  childMapId: id.nullable().default(null),
  label: z.string().max(200).default(''),
  note: z.string().max(5_000).default(''),
  icon: pinIcon.default('pin'),
  color: pinColor.default('accent'),
  layer: z.string().trim().min(1).max(60).default('Places'),
});
export const updatePinInput = z
  .object({
    x: z.number().finite(),
    y: z.number().finite(),
    entryId: id.nullable(),
    childMapId: id.nullable(),
    label: z.string().max(200),
    note: z.string().max(5_000),
    icon: pinIcon,
    color: pinColor,
    layer: z.string().trim().min(1).max(60),
  })
  .partial();

export type CreateMapInput = z.input<typeof createMapInput>;
export type UpdateMapInput = z.infer<typeof updateMapInput>;
export type CreatePinInput = z.input<typeof createPinInput>;
export type UpdatePinInput = z.infer<typeof updatePinInput>;
