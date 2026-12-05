import { describe, expect, it } from 'vitest';
import { tempWorld } from '../test/helpers.js';
import { localDate } from './goals.js';

describe('goals', () => {
  it('counts the words written today from scene saves', () => {
    const w = tempWorld('blank');
    const scene = w.manuscript.binder()[0]!.chapters[0]!.scenes[0]!;
    w.manuscript.updateScene(scene.id, { text: 'one two three four' });
    w.manuscript.updateScene(scene.id, { text: 'one two three four five six' });
    w.manuscript.updateScene(scene.id, { text: 'one two three four five' });
    expect(w.goals.summary().today).toEqual({ date: localDate(), words: 5 });
  });

  it('keeps a daily goal and a gap-free history', () => {
    const w = tempWorld('blank');
    w.goals.setDailyGoal(1500);
    w.goals.recordDelta(300, '2026-03-01');
    w.goals.recordDelta(-500, '2026-03-02');
    const s = w.goals.summary(3, '2026-03-03');
    expect(s.dailyGoal).toBe(1500);
    expect(s.history).toEqual([
      { date: '2026-03-01', words: 300 },
      { date: '2026-03-02', words: 0 },
      { date: '2026-03-03', words: 0 },
    ]);
  });

  it('counts a streak of writing days, even before writing today', () => {
    const w = tempWorld('blank');
    for (const d of ['2026-03-01', '2026-03-03', '2026-03-04']) w.goals.recordDelta(100, d);
    expect(w.goals.summary(7, '2026-03-05').streak).toBe(2);
    w.goals.recordDelta(10, '2026-03-05');
    expect(w.goals.summary(7, '2026-03-05').streak).toBe(3);
  });

  it('handles month and year boundaries', () => {
    const w = tempWorld('blank');
    const s = w.goals.summary(3, '2027-01-01');
    expect(s.history.map((d) => d.date)).toEqual(['2026-12-30', '2026-12-31', '2027-01-01']);
  });
});
