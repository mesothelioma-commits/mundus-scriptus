import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/queries', () => ({}));
vi.mock('@/lib/api', () => ({}));
const { daysUntil, wordsPerDay } = await import('./GoalStatus');
const { niceMax } = await import('./WordsChart');

const today = new Date(2026, 10, 25); // 25 Nov 2026

describe('goal math', () => {
  it('counts days to a deadline including today', () => {
    expect(daysUntil('2026-11-25', today)).toBe(1);
    expect(daysUntil('2026-11-30', today)).toBe(6);
    expect(daysUntil('2026-11-24', today)).toBe(0);
    expect(daysUntil(null, today)).toBeNull();
  });

  it('works out the daily pace', () => {
    expect(wordsPerDay(10_000, 4_000, '2026-11-30', today)).toBe(1000);
    expect(wordsPerDay(10_000, 12_000, '2026-11-30', today)).toBe(0);
    expect(wordsPerDay(10_000, 0, '2026-11-01', today)).toBeNull();
    expect(wordsPerDay(null, 0, '2026-11-30', today)).toBeNull();
  });

  it('rounds chart maxima to friendly numbers', () => {
    expect(niceMax(0)).toBe(100);
    expect(niceMax(812)).toBe(1000);
    expect(niceMax(1575)).toBe(2000);
    expect(niceMax(3100)).toBe(5000);
  });
});
