import { z } from 'zod';

/**
 * Books as books: how the writing space is laid out, the details that go on the title and
 * copyright pages, and how chapters and scenes are numbered.
 */

// Writing layouts

export const BOOK_LAYOUTS = {
  novel: {
    label: 'Novel',
    help: 'Indented paragraphs with no gaps, justified, like a printed book.',
  },
  manuscript: {
    label: 'Standard manuscript',
    help: 'Times New Roman, double-spaced, half-inch indents: what agents and editors expect.',
  },
  blocks: {
    label: 'Block paragraphs',
    help: 'No indents, a space between paragraphs, left-aligned.',
  },
  custom: {
    label: 'My appearance settings',
    help: 'Exactly the manuscript font and spacing set under Appearance.',
  },
} as const;
export type BookLayout = keyof typeof BOOK_LAYOUTS;
export const bookLayoutSchema = z.enum(['novel', 'manuscript', 'blocks', 'custom']);

// Paragraph styles the editor can apply to selected text (stored on paragraphs as `variant`)

export const PARAGRAPH_VARIANTS = {
  'no-indent': 'No indent',
  opening: 'Chapter opening',
  epigraph: 'Epigraph',
  letter: 'Letter or document',
  verse: 'Verse',
  attribution: 'Attribution',
} as const;
export type ParagraphVariant = keyof typeof PARAGRAPH_VARIANTS;
export const isParagraphVariant = (v: unknown): v is ParagraphVariant =>
  typeof v === 'string' && Object.hasOwn(PARAGRAPH_VARIANTS, v);

// Book details

const text = (max: number) => z.string().max(max).default('');

export const DEFAULT_RIGHTS =
  'All rights reserved. No part of this book may be reproduced in any form or by any electronic or mechanical means, including information storage and retrieval systems, without written permission from the author, except for the use of brief quotations in a book review.';
export const DEFAULT_DISCLAIMER =
  'This is a work of fiction. Names, characters, places, and incidents either are the products of the author’s imagination or are used fictitiously. Any resemblance to actual persons, living or dead, events, or locales is entirely coincidental.';

export const bookDetailsSchema = z.object({
  // Title page
  subtitle: text(300),
  author: text(200),
  seriesName: text(200),
  seriesNumber: text(20),
  // Copyright page
  copyrightYear: text(20),
  /** Defaults to the author when empty. */
  copyrightHolder: text(200),
  publisher: text(200),
  /** e.g. "First edition". */
  edition: text(100),
  /** Free text, e.g. "December 2026". Defaults to the month of export when empty. */
  publicationDate: text(100),
  isbn: text(40),
  ebookIsbn: text(40),
  rights: z.string().max(4000).default(DEFAULT_RIGHTS),
  disclaimer: z.boolean().default(true),
  /** Extra copyright-page lines: cover design, editing, permissions. One per line. */
  credits: text(4000),
  // Front matter
  dedication: text(2000),
  epigraph: text(4000),
  epigraphSource: text(300),
  // Back matter
  acknowledgments: text(20_000),
  aboutAuthor: text(10_000),
  /** Other books by the author, one per line. */
  alsoBy: text(4000),
  // Submission (Standard manuscript format title page)
  legalName: text(200),
  address: text(1000),
  email: text(200),
  phone: text(60),
  /** Cover image: an asset name in the world's assets folder. */
  cover: z
    .string()
    .regex(/^[0-9a-f-]{36}\.(png|jpg|webp|gif)$/)
    .nullable()
    .default(null),
});
export type BookDetails = z.infer<typeof bookDetailsSchema>;

/** Details as stored, with defaults for anything missing or invalid. */
export function parseBookDetails(raw: unknown): BookDetails {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const parsed = bookDetailsSchema.safeParse(obj);
  if (parsed.success) return parsed.data;
  // Keep every field that is valid on its own rather than losing them all.
  const out = bookDetailsSchema.parse({});
  for (const [key, field] of Object.entries(bookDetailsSchema.shape)) {
    const v = field.safeParse(obj[key]);
    if (v.success) (out as Record<string, unknown>)[key] = v.data;
  }
  return out;
}

/** What the UI may send: any subset of fields, without defaults filling in the rest. */
export const updateBookDetailsInput: z.ZodType<Partial<BookDetails>> = z.object(
  Object.fromEntries(
    Object.entries(bookDetailsSchema.shape).map(([k, v]) => [k, v.unwrap().optional()]),
  ),
) as z.ZodType<Partial<BookDetails>>;

// Numbering

const NUMBER_WORDS = [
  'zero',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
  'eleven',
  'twelve',
  'thirteen',
  'fourteen',
  'fifteen',
  'sixteen',
  'seventeen',
  'eighteen',
  'nineteen',
];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

/** 1 → "One", 42 → "Forty-Two", 115 → "One Hundred Fifteen". */
export function numberToWords(n: number): string {
  const words = (x: number): string => {
    if (x < 20) return NUMBER_WORDS[x]!;
    if (x < 100) return TENS[Math.floor(x / 10)]! + (x % 10 ? `-${NUMBER_WORDS[x % 10]}` : '');
    if (x < 1000)
      return `${NUMBER_WORDS[Math.floor(x / 100)]} hundred${x % 100 ? ` ${words(x % 100)}` : ''}`;
    return String(x);
  };
  return words(Math.max(0, Math.floor(n))).replace(
    /(^|[\s-])([a-z])/g,
    (_, a: string, b: string) => a + b.toUpperCase(),
  );
}

const WORD_PATTERN = [...NUMBER_WORDS.slice(1), ...TENS.slice(2)].join('|');
/**
 * A number someone typed into a title themselves: "Chapter 3", "Chapter Three", "Ch. 12",
 * "Chapter XIV", "Scene 2", optionally followed by a separator. The app numbers chapters and
 * scenes itself, so an old typed-in number is dropped from the displayed title.
 */
const SEP = String.raw`[-–—:.,|]`;
const TYPED_NUMBER = new RegExp(
  // Digits may run straight into the title ("Chapter 3 The Race"); roman numerals and words
  // only count when a separator or the end follows, so "Chapter I Remember" stays intact.
  String.raw`^\s*(?:chapter|ch\.?|scene)\s+(?:\d+\b|(?:[ivxlcdm]+|(?:${WORD_PATTERN})(?:[\s-](?:${WORD_PATTERN}))?)(?=\s*(?:${SEP}|$)))\s*(?:${SEP}\s*)?`,
  'i',
);

/** The part of a chapter or scene title the writer chose, without a typed-in number. */
export function cleanTitle(title: string): string {
  return title.replace(TYPED_NUMBER, '').trim();
}

/** Chapter titles that usually stand without a number. */
const UNNUMBERED =
  /^\s*(prologue|epilogue|interlude|foreword|preface|introduction|afterword|coda|part\b)/i;
export const usuallyUnnumbered = (title: string) => UNNUMBERED.test(cleanTitle(title));

/** Numbers for a book's chapters in order: unnumbered chapters are skipped, not counted. */
export function chapterNumbers<T extends { id: string; numbered: boolean }>(
  chapters: T[],
): Map<string, number | null> {
  const out = new Map<string, number | null>();
  let n = 0;
  for (const c of chapters) out.set(c.id, c.numbered ? ++n : null);
  return out;
}

export type ChapterNumberStyle = 'words' | 'digits' | 'bare-words' | 'bare-digits' | 'none';

/** "Chapter One", "Chapter 1", "One", "1", or nothing. */
export function chapterNumberText(n: number | null, style: ChapterNumberStyle = 'digits'): string {
  if (n === null || style === 'none') return '';
  switch (style) {
    case 'words':
      return `Chapter ${numberToWords(n)}`;
    case 'bare-words':
      return numberToWords(n);
    case 'bare-digits':
      return String(n);
    default:
      return `Chapter ${n}`;
  }
}

/** How the app shows a chapter: "Chapter 3 · The Race", "Chapter 3", or "Prologue". */
export function chapterLabel(title: string, n: number | null): string {
  const t = cleanTitle(title);
  if (n === null) return t || 'Untitled chapter';
  return t ? `Chapter ${n} · ${t}` : `Chapter ${n}`;
}

/** How the app shows a scene: "Scene 2 · The Ambush" or "Scene 2". */
export function sceneLabel(title: string, n: number): string {
  const t = cleanTitle(title);
  return t ? `Scene ${n} · ${t}` : `Scene ${n}`;
}
