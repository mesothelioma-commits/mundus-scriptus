import { describe, expect, it } from 'vitest';
import { PRESET_THEMES, resolveTheme } from '@wb/core/shared';
import { contrastProblems, contrastRatio } from './contrast';

describe('contrast', () => {
  it('computes WCAG ratios', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 1);
    expect(contrastRatio('#fff', '#fff')).toBeCloseTo(1, 5);
  });

  it('every preset theme passes its own readability checks', () => {
    for (const theme of PRESET_THEMES) {
      expect(contrastProblems(resolveTheme(theme)), theme.id).toEqual([]);
    }
  });
});
