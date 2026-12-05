import { describe, expect, it } from 'vitest';
import { countWords } from './wordCount.js';

describe('countWords', () => {
  it('handles empty and whitespace-only text', () => {
    expect(countWords('')).toBe(0);
    expect(countWords('   \n\t ')).toBe(0);
  });

  it('counts simple words across lines', () => {
    expect(countWords('The tower\nfell at dawn.')).toBe(5);
  });

  it('counts hyphenated and contracted words once', () => {
    expect(countWords("A well-known mage didn't flee.")).toBe(5);
    expect(countWords('She wasn’t afraid.')).toBe(3);
  });

  it('ignores standalone punctuation and em dashes', () => {
    expect(countWords('Wait — what? ... !')).toBe(2);
  });

  it('counts numbers and non-Latin scripts', () => {
    expect(countWords('In 1042 the Émpire of Þórr fell')).toBe(7);
  });
});
