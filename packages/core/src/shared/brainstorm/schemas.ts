import { z } from 'zod';

/**
 * Brainstorms: planning that happens before (and beside) the writing. One table holds them
 * all; each kind keeps its own data as JSON, read through these schemas. Every field has a
 * default, so a save from an older version, or one with fields missing, always loads.
 */

export const BRAINSTORM_KINDS = ['board', 'character', 'structure', 'scene'] as const;
export type BrainstormKind = (typeof BRAINSTORM_KINDS)[number];

const text = z.string().default('');
const id = z.string().min(1);

// Scene cards

export const valueSign = z.enum(['', '+', '-']).default('');

export const sceneCardSchema = z.object({
  goal: text,
  conflict: text,
  disaster: text,
  reaction: text,
  dilemma: text,
  decision: text,
  /** Entry ids. */
  pov: z.string().nullable().default(null),
  present: z.array(z.string()).default([]),
  setting: z.string().nullable().default(null),
  stakes: text,
  /** Story Grid style value shift: the value at stake and whether it starts and ends + or −. */
  value: text,
  valueStart: valueSign,
  valueEnd: valueSign,
  notes: text,
});
export type SceneCard = z.infer<typeof sceneCardSchema>;

// Structure (one per book)

export const NOTE_COLORS = [1, 2, 3, 4, 5, 6] as const;
const noteColor = z.number().int().min(1).max(6).default(1);

export const beatSchema = z.object({
  id,
  name: text,
  guidance: text,
  /** Where the beat usually falls, as a percentage of the book; null for no target. */
  position: z.number().min(0).max(100).nullable().default(null),
  notes: text,
  chapterIds: z.array(z.string()).default([]),
});
export type Beat = z.infer<typeof beatSchema>;

export const plotlineSchema = z.object({ id, name: text, color: noteColor });
export type Plotline = z.infer<typeof plotlineSchema>;

export const structureSchema = z.object({
  /** The framework the beats came from (null: started blank). */
  framework: z.string().nullable().default(null),
  premise: z.object({ logline: text, paragraph: text, page: text }).prefault({}),
  beats: z.array(beatSchema).default([]),
  plotlines: z.array(plotlineSchema).default([]),
  /** Plotline grid notes, keyed `${plotlineId}:${chapterId}`. */
  cells: z.record(z.string(), z.string()).default({}),
});
export type StructurePlan = z.infer<typeof structureSchema>;

// Character workshop (one per character entry)

export const CORE_KEYS = [
  'want',
  'need',
  'wound',
  'lie',
  'fear',
  'contradiction',
  'secret',
  'arcFrom',
  'arcTo',
] as const;
export type CoreKey = (typeof CORE_KEYS)[number];

export const VOICE_KEYS = [
  'register',
  'rhythm',
  'favourite',
  'never',
  'tics',
  'notices',
  'sample',
] as const;
export type VoiceKey = (typeof VOICE_KEYS)[number];

export const answerSchema = z.object({
  id,
  /** The deck question it answers; null for the writer's own question. */
  questionId: z.string().nullable().default(null),
  question: text,
  answer: text,
  pinned: z.boolean().default(false),
});
export type InterviewAnswer = z.infer<typeof answerSchema>;

export const momentSchema = z.object({
  id,
  situation: text,
  /** Each character's line, by entry id. */
  lines: z.record(z.string(), z.string()).default({}),
});
export type VoiceMoment = z.infer<typeof momentSchema>;

export const characterWorkshopSchema = z.object({
  core: z
    .object({
      want: text,
      need: text,
      wound: text,
      lie: text,
      fear: text,
      contradiction: text,
      secret: text,
      arcFrom: text,
      arcTo: text,
    })
    .prefault({}),
  answers: z.array(answerSchema).default([]),
  /** Deck questions passed over, so they stop coming up. */
  skipped: z.array(z.string()).default([]),
  voice: z
    .object({
      register: text,
      rhythm: text,
      favourite: text,
      never: text,
      tics: text,
      notices: text,
      sample: text,
    })
    .prefault({}),
  moments: z.array(momentSchema).default([]),
});
export type CharacterWorkshop = z.infer<typeof characterWorkshopSchema>;

// Idea boards

export const boardNodeSchema = z.object({
  id,
  type: z.enum(['note', 'entry', 'frame']).default('note'),
  x: z.number().default(0),
  y: z.number().default(0),
  w: z.number().positive().optional(),
  h: z.number().positive().optional(),
  text,
  color: noteColor,
  entryId: z.string().optional(),
  /** What the note was turned into. */
  promoted: z.object({ kind: z.enum(['entry', 'scene', 'beat']), id: z.string() }).optional(),
});
export type BoardNode = z.infer<typeof boardNodeSchema>;

export const boardEdgeSchema = z.object({ id, source: id, target: id, label: text });
export type BoardEdge = z.infer<typeof boardEdgeSchema>;

export const boardSchema = z.object({
  nodes: z.array(boardNodeSchema).default([]),
  edges: z.array(boardEdgeSchema).default([]),
});
export type IdeaBoard = z.infer<typeof boardSchema>;

export const BRAINSTORM_DATA = {
  board: boardSchema,
  character: characterWorkshopSchema,
  structure: structureSchema,
  scene: sceneCardSchema,
} as const;

export interface BrainstormDataMap {
  board: IdeaBoard;
  character: CharacterWorkshop;
  structure: StructurePlan;
  scene: SceneCard;
}

export interface Brainstorm<K extends BrainstormKind = BrainstormKind> {
  id: string;
  kind: K;
  title: string;
  /** What it is about: a character entry, a book, a scene or chapter; null for none. */
  subjectId: string | null;
  data: BrainstormDataMap[K];
  position: number;
  createdAt: string;
  updatedAt: string;
}

/** Read stored data for a kind, falling back to empty data if it can't be read. */
export function parseBrainstormData<K extends BrainstormKind>(
  kind: K,
  raw: unknown,
): BrainstormDataMap[K] {
  const schema = BRAINSTORM_DATA[kind];
  const parsed = schema.safeParse(raw ?? {});
  return (parsed.success ? parsed.data : schema.parse({})) as BrainstormDataMap[K];
}

export const createBrainstormInput = z.object({
  id: z.string().min(1).optional(),
  kind: z.enum(BRAINSTORM_KINDS),
  title: z.string().max(200).default(''),
  subjectId: z.string().nullable().default(null),
  data: z.unknown().optional(),
});
export type CreateBrainstormInput = z.input<typeof createBrainstormInput>;

export const updateBrainstormInput = z.object({
  title: z.string().max(200).optional(),
  subjectId: z.string().nullable().optional(),
  /** Top-level data keys to replace; null removes a key (back to its default). */
  dataPatch: z.record(z.string(), z.unknown()).optional(),
});
export type UpdateBrainstormInput = z.input<typeof updateBrainstormInput>;
