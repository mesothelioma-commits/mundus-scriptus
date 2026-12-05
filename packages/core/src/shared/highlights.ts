import { z } from 'zod';

/**
 * How the manuscript marks codex names, per world: which entry types are underlined when the
 * editor notices their names, in which color, and single entries the writer switched off
 * (a character called "Rose" in a book full of flowers). Colors left unset use the theme's.
 */

const hexColor = z.string().regex(/^#[0-9a-f]{6}$/i);

export const typeHighlightSchema = z.object({
  /** Detected names of this type are not underlined. */
  off: z.boolean().default(false),
  /** Color for this type's underlines and links; the theme's colors when unset. */
  color: hexColor.optional(),
});
export type TypeHighlight = z.infer<typeof typeHighlightSchema>;

export const worldHighlightsSchema = z.object({
  types: z.record(z.string(), typeHighlightSchema).default({}),
  /** Entries whose names are never underlined. */
  offEntries: z.array(z.string()).default([]),
});
export type WorldHighlights = z.infer<typeof worldHighlightsSchema>;

export const NO_HIGHLIGHT_CHANGES: WorldHighlights = { types: {}, offEntries: [] };

/** Whether a detected name of this entry should be underlined. */
export function underlines(h: WorldHighlights, entryId: string, type: string | undefined): boolean {
  if (h.offEntries.includes(entryId)) return false;
  return !(type && h.types[type]?.off);
}

/** Switch one entry's underline on or off. */
export function withEntryUnderline(
  h: WorldHighlights,
  entryId: string,
  on: boolean,
): WorldHighlights {
  const rest = h.offEntries.filter((id) => id !== entryId);
  return { ...h, offEntries: on ? rest : [...rest, entryId] };
}

/** Change one entry type's settings; a type back at its defaults is dropped. */
export function withTypeHighlight(
  h: WorldHighlights,
  type: string,
  patch: Partial<TypeHighlight>,
): WorldHighlights {
  const next = { ...(h.types[type] ?? { off: false }), ...patch };
  const types = { ...h.types };
  if (!next.off && !next.color) delete types[type];
  else types[type] = { off: next.off, ...(next.color ? { color: next.color } : {}) };
  return { ...h, types };
}
