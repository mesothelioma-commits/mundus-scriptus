import { describe, expect, it } from 'vitest';
import {
  chapterLabel,
  chapterNumberText,
  chapterNumbers,
  cleanTitle,
  numberToWords,
  parseBookDetails,
  sceneLabel,
  usuallyUnnumbered,
} from './book.js';

describe('chapter and scene titles', () => {
  it('drops a number the writer typed in, so the app can number by position', () => {
    expect(cleanTitle('Chapter 1 - The Race')).toBe('The Race');
    expect(cleanTitle('Chapter 12: Ashes')).toBe('Ashes');
    expect(cleanTitle('chapter three — Bells')).toBe('Bells');
    expect(cleanTitle('Chapter Twenty-One. Home')).toBe('Home');
    expect(cleanTitle('Ch. 4 The Gate')).toBe('The Gate');
    expect(cleanTitle('Chapter XIV')).toBe('');
    expect(cleanTitle('Chapter 1')).toBe('');
    expect(cleanTitle('Scene 2 - The Ambush')).toBe('The Ambush');
  });

  it('leaves titles alone that only start with similar words', () => {
    expect(cleanTitle('The Race')).toBe('The Race');
    expect(cleanTitle('Chapter I Remember')).toBe('Chapter I Remember');
    expect(cleanTitle('Scene of the Crime')).toBe('Scene of the Crime');
    expect(cleanTitle('Chapters of Ash')).toBe('Chapters of Ash');
  });

  it('labels chapters and scenes with their number and title', () => {
    expect(chapterLabel('The Race', 1)).toBe('Chapter 1 · The Race');
    expect(chapterLabel('', 3)).toBe('Chapter 3');
    expect(chapterLabel('Chapter 1 - The Race', 4)).toBe('Chapter 4 · The Race');
    expect(chapterLabel('Prologue', null)).toBe('Prologue');
    expect(sceneLabel('The Ambush', 2)).toBe('Scene 2 · The Ambush');
    expect(sceneLabel('Scene 1', 1)).toBe('Scene 1');
  });

  it('numbers chapters in order, skipping unnumbered ones', () => {
    const numbers = chapterNumbers([
      { id: 'p', numbered: false },
      { id: 'a', numbered: true },
      { id: 'i', numbered: false },
      { id: 'b', numbered: true },
    ]);
    expect([...numbers.values()]).toEqual([null, 1, null, 2]);
  });

  it('spots titles that usually go unnumbered', () => {
    expect(usuallyUnnumbered('Prologue')).toBe(true);
    expect(usuallyUnnumbered('Epilogue: After')).toBe(true);
    expect(usuallyUnnumbered('Part Two')).toBe(true);
    expect(usuallyUnnumbered('The Race')).toBe(false);
    expect(usuallyUnnumbered('Partners')).toBe(false);
  });

  it('writes chapter numbers in the chosen style', () => {
    expect(numberToWords(1)).toBe('One');
    expect(numberToWords(21)).toBe('Twenty-One');
    expect(numberToWords(115)).toBe('One Hundred Fifteen');
    expect(chapterNumberText(7, 'words')).toBe('Chapter Seven');
    expect(chapterNumberText(7, 'digits')).toBe('Chapter 7');
    expect(chapterNumberText(7, 'bare-words')).toBe('Seven');
    expect(chapterNumberText(7, 'bare-digits')).toBe('7');
    expect(chapterNumberText(7, 'none')).toBe('');
    expect(chapterNumberText(null, 'words')).toBe('');
  });
});

describe('book details', () => {
  it('fills in defaults and keeps valid fields when others are bad', () => {
    const d = parseBookDetails({ author: 'A. Writer', cover: '../../evil.png', disclaimer: 'yes' });
    expect(d.author).toBe('A. Writer');
    expect(d.cover).toBeNull();
    expect(d.disclaimer).toBe(true);
    expect(d.rights).toMatch(/^All rights reserved/);
  });
});
