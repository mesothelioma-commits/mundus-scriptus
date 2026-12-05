/**
 * Count words the way writers expect: hyphenated and apostrophe words count once
 * ("well-known", "don't"), numbers count, and punctuation or dashes alone do not.
 */
const WORD = /[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu;

export function countWords(text: string): number {
  if (!text) return 0;
  return text.match(WORD)?.length ?? 0;
}
