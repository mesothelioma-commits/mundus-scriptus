import {
  chapterNumberText,
  chapterNumbers,
  cleanTitle,
  DEFAULT_DISCLAIMER,
  type BookDetails,
  type ChapterNumberStyle,
} from '../shared/book.js';
import { NotFoundError } from '../errors.js';
import { CURRENT, type DraftMix } from '../shared/drafts.js';
import { isEmptyDoc } from '../shared/text/docToHtml.js';
import type { Book } from '../shared/types.js';
import type { WorldHandle } from '../world/world.js';

/** Choices every book export shares. */
export interface BookExportOptions {
  /** "Chapter One", "Chapter 1", "One", "1", or no number. */
  numberStyle?: ChapterNumberStyle;
  /** Include a table of contents. */
  contents?: boolean;
  /** Put the book's cover first, when it has one. On by default. */
  cover?: boolean;
  /** Which version to export (the current draft by default), and per-chapter overrides. */
  mix?: Partial<DraftMix>;
}

/** One version of a book's chapters, read the same way whether current or saved. */
interface SourceChapter {
  id: string;
  title: string;
  numbered: boolean;
  scenes: { content: unknown; wordCount: number }[];
}

/** A book's chapters in one version: the current draft, or a saved draft of that book. */
function versionChapters(world: WorldHandle, bookId: string, ref: string): SourceChapter[] | null {
  if (ref === CURRENT) {
    const book = world.manuscript.binder().find((b) => b.id === bookId);
    return (
      book?.chapters.map((c) => ({
        id: c.id,
        title: c.title,
        numbered: c.numbered,
        scenes: c.scenes.map((s) => ({
          content: world.manuscript.getScene(s.id).content,
          wordCount: s.wordCount,
        })),
      })) ?? null
    );
  }
  try {
    const draft = world.drafts.get(ref);
    return draft.bookId === bookId ? draft.snapshot.chapters : null;
  } catch {
    return null;
  }
}

export interface AssembledChapter {
  id: string;
  number: number | null;
  /** "Chapter One", or empty for an unnumbered chapter or when numbers are off. */
  numberText: string;
  /** The writer's own title, without any typed-in number. May be empty. */
  title: string;
  /** One line for the contents: "Chapter One: The Race", "Prologue". */
  tocLabel: string;
  /** Scene documents (TipTap JSON) in order, empty scenes left out. */
  scenes: unknown[];
}

export interface AssembledBook {
  book: Book;
  details: BookDetails;
  /** Author with a fallback, for running heads and metadata. */
  author: string;
  chapters: AssembledChapter[];
  /** Copyright page, one paragraph per entry. */
  copyright: string[];
  wordCount: number;
  contents: boolean;
}

const monthYear = (d: Date) => d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

/** The copyright page as paragraphs, with sensible defaults for anything left blank. */
export function copyrightLines(details: BookDetails, author: string, date = new Date()): string[] {
  const year = details.copyrightYear.trim() || String(date.getFullYear());
  const holder = details.copyrightHolder.trim() || author;
  const lines: string[] = [];
  lines.push(holder ? `Copyright © ${year} ${holder}` : `Copyright © ${year}`);
  if (details.rights.trim()) lines.push(details.rights.trim());
  if (details.disclaimer) lines.push(DEFAULT_DISCLAIMER);
  if (details.isbn.trim())
    lines.push(`ISBN ${details.isbn.trim()}${details.ebookIsbn.trim() ? ' (print)' : ''}`);
  if (details.ebookIsbn.trim()) lines.push(`ISBN ${details.ebookIsbn.trim()} (ebook)`);
  for (const credit of details.credits
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)) {
    lines.push(credit);
  }
  if (details.publisher.trim()) lines.push(`Published by ${details.publisher.trim()}`);
  const edition = details.edition.trim() || 'First edition';
  lines.push(`${edition}: ${details.publicationDate.trim() || monthYear(date)}`);
  return lines;
}

/** A book ready to lay out: numbered chapters, non-empty scenes, and its front matter. */
export function assembleBook(
  world: WorldHandle,
  bookId: string,
  opts: BookExportOptions = {},
): AssembledBook | null {
  const book = world.manuscript.binder().find((b) => b.id === bookId);
  if (!book) return null;
  const style = opts.numberStyle ?? 'words';
  const base = versionChapters(world, bookId, opts.mix?.base ?? CURRENT);
  if (!base) throw new NotFoundError('Draft');
  const sources = new Map<string, SourceChapter[] | null>();
  const source = (ref: string) => {
    if (!sources.has(ref)) sources.set(ref, versionChapters(world, bookId, ref));
    return sources.get(ref);
  };
  // Swap in other versions of chapters where asked; a chapter a version lacks stays as it is.
  const picked = base.map((c) => {
    const ref = opts.mix?.chapters?.[c.id];
    const other = ref ? source(ref)?.find((o) => o.id === c.id) : undefined;
    return other ? { ...other, numbered: c.numbered } : c;
  });
  const numbers = chapterNumbers(picked);
  const author = book.details.author.trim();
  let wordCount = 0;

  const chapters = picked
    .map((c): AssembledChapter => {
      const scenes = c.scenes
        .map((s) => {
          wordCount += s.wordCount;
          return s.content;
        })
        .filter((doc) => !isEmptyDoc(doc));
      const number = numbers.get(c.id) ?? null;
      const numberText = chapterNumberText(number, style);
      const title = cleanTitle(c.title);
      const tocLabel =
        numberText && title ? `${numberText}: ${title}` : numberText || title || 'Untitled';
      return { id: c.id, number, numberText, title, tocLabel, scenes };
    })
    .filter((c) => c.scenes.length > 0);

  return {
    book,
    details: book.details,
    author,
    chapters,
    copyright: copyrightLines(book.details, author),
    wordCount,
    contents: opts.contents ?? true,
  };
}

/** Round a manuscript's length the way submissions state it: "about 85,000 words". */
export function roundedWordCount(words: number): string {
  if (words < 1000)
    return `${Math.max(100, Math.round(words / 100) * 100).toLocaleString('en-US')}`;
  if (words < 10_000) return (Math.round(words / 500) * 500).toLocaleString('en-US');
  return (Math.round(words / 1000) * 1000).toLocaleString('en-US');
}

/** Lines of free text, trimmed, blank lines dropped. */
export const lines = (s: string) =>
  s
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

/** Paragraphs of free text: blank lines separate paragraphs, single newlines are kept as breaks. */
export const paragraphs = (s: string) =>
  s
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
