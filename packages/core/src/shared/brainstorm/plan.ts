import type { BinderBook } from '../types.js';
import { FRAMEWORKS } from './frameworks.js';
import type { Beat, SceneCard } from './schemas.js';

/** Helpers shared by the planners and the server. */

export const newPlanId = () => crypto.randomUUID();

/** Fresh beats from a framework, ready to fill in. */
export function beatsFromFramework(frameworkId: string): Beat[] {
  const fw = FRAMEWORKS.find((f) => f.id === frameworkId);
  return (fw?.beats ?? []).map((b) => ({
    id: newPlanId(),
    name: b.name,
    guidance: b.guidance,
    position: b.position,
    notes: '',
    chapterIds: [],
  }));
}

/**
 * Where each chapter starts in its book, as a percentage of the book's words (chapters
 * without words are spread by count instead, so an unwritten book still has a shape).
 */
export function chapterPositions(book: BinderBook): Record<string, number> {
  const words = book.chapters.map((c) => c.scenes.reduce((n, s) => n + s.wordCount, 0));
  const total = words.reduce((a, b) => a + b, 0);
  const out: Record<string, number> = {};
  let before = 0;
  book.chapters.forEach((c, i) => {
    out[c.id] =
      total > 0
        ? (before / total) * 100
        : book.chapters.length
          ? (i / book.chapters.length) * 100
          : 0;
    before += words[i]!;
  });
  return out;
}

export interface ChapterSpan {
  start: number;
  end: number;
  words: number;
}

/**
 * The stretch of the book each chapter covers, as percentages of its words. When the book
 * has no words yet, chapters share it equally by count, so a plan still has a shape.
 */
export function chapterSpans(book: BinderBook): Record<string, ChapterSpan> {
  const words = book.chapters.map((c) => c.scenes.reduce((n, s) => n + s.wordCount, 0));
  const total = words.reduce((a, b) => a + b, 0);
  const n = book.chapters.length;
  const out: Record<string, ChapterSpan> = {};
  let before = 0;
  book.chapters.forEach((c, i) => {
    const w = words[i]!;
    out[c.id] =
      total > 0
        ? { start: (before / total) * 100, end: ((before + w) / total) * 100, words: w }
        : { start: (i / n) * 100, end: ((i + 1) / n) * 100, words: 0 };
    before += w;
  });
  return out;
}

export type BeatFit = 'on' | 'early' | 'late';

/**
 * Whether a chapter sits where its beat aims to fall. "Early" means the chapter is
 * entirely before the target, "late" entirely after it; a little slack either side.
 */
export function beatFit(target: number | null, span: ChapterSpan, slack = 3): BeatFit | null {
  if (target === null) return null;
  if (span.end + slack < target) return 'early';
  if (span.start - slack > target) return 'late';
  return 'on';
}

export type BeatStatus = 'empty' | 'planned' | 'written';

/** Not started, planned (notes or an unwritten chapter), or written (a chapter has words). */
export function beatStatus(beat: Beat, spans: Record<string, ChapterSpan>): BeatStatus {
  const attached = beat.chapterIds.filter((id) => id in spans);
  if (attached.some((id) => spans[id]!.words > 0)) return 'written';
  if (attached.length > 0 || beat.notes.trim()) return 'planned';
  return 'empty';
}

/** True when a scene card has nothing written in it. */
export function isEmptyCard(card: SceneCard): boolean {
  return (
    !card.pov &&
    !card.setting &&
    card.present.length === 0 &&
    !card.valueStart &&
    !card.valueEnd &&
    [
      card.goal,
      card.conflict,
      card.disaster,
      card.reaction,
      card.dilemma,
      card.decision,
      card.stakes,
      card.value,
      card.notes,
    ].every((t) => !t.trim())
  );
}

const sentence = (s: string) => {
  const t = s.trim().replace(/\s+/g, ' ');
  if (!t) return '';
  const capped = t.charAt(0).toUpperCase() + t.slice(1);
  return /[.!?…]$/.test(capped) ? capped : `${capped}.`;
};

/**
 * A one-paragraph synopsis built from a scene card, for the binder. `names` resolves entry
 * ids (POV, setting) to names.
 */
export function cardSynopsis(card: SceneCard, names: (id: string) => string | undefined): string {
  const pov = card.pov ? names(card.pov) : undefined;
  const setting = card.setting ? names(card.setting) : undefined;
  const parts: string[] = [];
  const lead = [pov, setting && `at ${setting}`].filter(Boolean).join(' ');
  if (card.goal.trim()) parts.push(sentence(lead ? `${lead}: ${card.goal}` : card.goal));
  else if (lead) parts.push(sentence(lead));
  const conflict = card.conflict.trim().replace(/^but\s+/i, '');
  if (conflict) parts.push(sentence(`But ${conflict}`));
  if (card.disaster.trim()) parts.push(sentence(card.disaster));
  if (card.reaction.trim()) parts.push(sentence(card.reaction));
  if (card.dilemma.trim()) parts.push(sentence(card.dilemma));
  if (card.decision.trim()) parts.push(sentence(card.decision));
  if (card.stakes.trim()) parts.push(sentence(`At stake: ${card.stakes}`));
  return parts.join(' ');
}
