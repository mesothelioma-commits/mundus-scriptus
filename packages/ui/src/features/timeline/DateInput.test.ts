import { describe, expect, it, vi } from 'vitest';

vi.mock('@/components/ui/Field', () => ({}));
const { joinYear, splitYear } = await import('./DateInput');

describe('era years', () => {
  it('shows years before the era as positive numbers', () => {
    expect(splitYear(34)).toEqual({ n: 34, before: false });
    expect(splitYear(0)).toEqual({ n: 1, before: true });
    expect(splitYear(-39)).toEqual({ n: 40, before: true });
  });

  it('round-trips', () => {
    for (const y of [-500, -1, 0, 1, 2, 1000]) {
      const s = splitYear(y);
      expect(joinYear(s.n, s.before)).toBe(y);
    }
  });
});
