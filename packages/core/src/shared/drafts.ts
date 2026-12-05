import { z } from 'zod';

/**
 * Drafts of a book: frozen, read-only copies kept beside the manuscript. Only the current
 * draft is ever edited; earlier drafts and final versions can be read, exported, mixed
 * chapter by chapter, and copied back from. Chapter and scene ids are the live ones, which
 * is how versions of the same chapter are matched.
 */

/** `backup` is the automatic copy saved before text is copied back from a draft. */
export const DRAFT_KINDS = ['draft', 'final', 'backup'] as const;
export type DraftKind = (typeof DRAFT_KINDS)[number];

export const draftSceneSchema = z.object({
  id: z.string(),
  title: z.string(),
  synopsis: z.string().default(''),
  content: z.unknown(),
  text: z.string().default(''),
  wordCount: z.number().default(0),
});
export const draftChapterSchema = z.object({
  id: z.string(),
  title: z.string(),
  numbered: z.boolean().default(true),
  scenes: z.array(draftSceneSchema),
});
export const draftSnapshotSchema = z.object({
  title: z.string(),
  chapters: z.array(draftChapterSchema),
});
export type DraftScene = z.infer<typeof draftSceneSchema>;
export type DraftChapter = z.infer<typeof draftChapterSchema>;
export type DraftSnapshot = z.infer<typeof draftSnapshotSchema>;

export interface BookDraft {
  id: string;
  bookId: string;
  name: string;
  kind: DraftKind;
  note: string;
  wordCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface BookDraftFull extends BookDraft {
  snapshot: DraftSnapshot;
}

const draftName = z.string().trim().min(1, 'Give the draft a name').max(120);

export const createDraftInput = z.object({
  name: draftName.optional(),
  kind: z.enum(DRAFT_KINDS).default('draft'),
  note: z.string().max(5000).default(''),
});
export const updateDraftInput = z
  .object({ name: draftName, note: z.string().max(5000), kind: z.enum(DRAFT_KINDS) })
  .partial();
export const restoreDraftInput = z.union([
  z.object({ sceneId: z.string().min(1) }),
  z.object({ chapterId: z.string().min(1) }),
]);
export type CreateDraftInput = z.input<typeof createDraftInput>;
export type UpdateDraftInput = z.infer<typeof updateDraftInput>;
export type RestoreDraftInput = z.infer<typeof restoreDraftInput>;

/** "current", or a saved draft's id. */
export type VersionRef = string;
export const CURRENT = 'current';

/** Which version to export, and per chapter, which version to take that chapter's text from. */
export const draftMixSchema = z.object({
  base: z.string().default(CURRENT),
  chapters: z.record(z.string(), z.string()).default({}),
});
export type DraftMix = z.infer<typeof draftMixSchema>;

/** The number the current draft goes by: one more than the drafts saved before it. */
export function currentDraftNumber(drafts: Pick<BookDraft, 'kind'>[]): number {
  return drafts.filter((d) => d.kind === 'draft').length + 1;
}

const KIND_ORDER: Record<DraftKind, number> = { final: 0, draft: 1, backup: 2 };

/** Drafts for pickers: final versions, then drafts, then automatic copies; newest first. */
export function sortDrafts<T extends Pick<BookDraft, 'kind' | 'createdAt'>>(drafts: T[]): T[] {
  return [...drafts].sort(
    (a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || b.createdAt.localeCompare(a.createdAt),
  );
}
