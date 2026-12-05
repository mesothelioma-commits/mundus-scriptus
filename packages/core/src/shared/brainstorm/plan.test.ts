import { describe, expect, it } from 'vitest';
import type { BinderBook } from '../types.js';
import { beatFit, beatStatus, chapterSpans } from './plan.js';
import { suggestField, SUMMARY_TARGET } from './characters.js';

const book = (words: number[]) =>
  ({
    id: 'b',
    title: 'Book',
    chapters: words.map((w, i) => ({
      id: `c${i}`,
      title: '',
      scenes: [{ id: `s${i}`, wordCount: w }],
    })),
  }) as unknown as BinderBook;

describe('chapter spans and beat fit', () => {
  it('measures chapters by words, or by count when nothing is written', () => {
    expect(chapterSpans(book([100, 300]))).toEqual({
      c0: { start: 0, end: 25, words: 100 },
      c1: { start: 25, end: 100, words: 300 },
    });
    expect(chapterSpans(book([0, 0]))).toEqual({
      c0: { start: 0, end: 50, words: 0 },
      c1: { start: 50, end: 100, words: 0 },
    });
    expect(chapterSpans(book([500]))).toEqual({ c0: { start: 0, end: 100, words: 500 } });
  });

  it('calls a chapter on target when the beat falls inside it', () => {
    const spans = chapterSpans(book([100, 300]));
    expect(beatFit(10, spans.c0!)).toBe('on'); // chapter 1 starts at 0% but holds 10%
    expect(beatFit(75, spans.c0!)).toBe('early');
    expect(beatFit(10, spans.c1!)).toBe('late');
    expect(beatFit(27, spans.c0!)).toBe('on'); // within the slack
    expect(beatFit(null, spans.c0!)).toBeNull();
  });

  it('gives a beat a status from its notes and chapters', () => {
    const spans = chapterSpans(book([0, 0]));
    const beat = { id: 'x', name: 'B', guidance: '', position: 10, notes: '', chapterIds: [] };
    expect(beatStatus(beat, spans)).toBe('empty');
    expect(beatStatus({ ...beat, notes: 'Storm' }, spans)).toBe('planned');
    expect(beatStatus({ ...beat, chapterIds: ['c0'] }, spans)).toBe('planned');
    expect(beatStatus({ ...beat, chapterIds: ['c0'] }, chapterSpans(book([20, 0])))).toBe(
      'written',
    );
    expect(beatStatus({ ...beat, chapterIds: ['gone'] }, spans)).toBe('empty');
  });
});

describe('suggestField', () => {
  const fields = ['personality', 'backstory', 'voice'];
  it('sends answers where their question group belongs', () => {
    expect(suggestField('past-1', fields)).toBe('backstory');
    expect(suggestField('voice-1', fields)).toBe('voice');
    expect(suggestField('core-1', fields)).toBe('personality');
    expect(suggestField(null, fields)).toBe('personality');
    expect(suggestField('past-1', ['role'])).toBe(SUMMARY_TARGET);
  });
});
