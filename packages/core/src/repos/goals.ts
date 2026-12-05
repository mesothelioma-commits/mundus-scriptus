import type { Db } from '../db/database.js';
import type { DayWords, GoalsSummary } from '../shared/types.js';

/** Local calendar date as YYYY-MM-DD. */
export function localDate(d = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function addDays(date: string, delta: number): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return localDate(new Date(y, m - 1, d + delta));
}

export class GoalsRepo {
  constructor(private db: Db) {}

  /** Record a change in a scene's word count against today's total. */
  recordDelta(delta: number, date = localDate()) {
    if (!delta) return;
    this.db.run(
      `INSERT INTO writing_day (date, words) VALUES (?, ?)
       ON CONFLICT(date) DO UPDATE SET words = words + excluded.words`,
      [date, delta],
    );
  }

  setDailyGoal(goal: number | null) {
    this.db.run('UPDATE world SET daily_goal = ?', [goal]);
  }

  summary(days = 30, today = localDate()): GoalsSummary {
    const goal = this.db.get<{ daily_goal: number | null }>('SELECT daily_goal FROM world LIMIT 1');
    const from = addDays(today, -(days - 1));
    const rows = this.db.all<DayWords>(
      'SELECT date, words FROM writing_day WHERE date >= ? AND date <= ?',
      [from, today],
    );
    const byDate = new Map(rows.map((r) => [r.date, Math.max(0, r.words)]));
    const history: DayWords[] = [];
    for (let i = 0; i < days; i++) {
      const date = addDays(from, i);
      history.push({ date, words: byDate.get(date) ?? 0 });
    }

    // Streak: today counts if written; otherwise start from yesterday so it isn't lost mid-day.
    let streak = 0;
    let cursor = (byDate.get(today) ?? 0) > 0 ? today : addDays(today, -1);
    for (;;) {
      const row = this.db.get<{ words: number }>('SELECT words FROM writing_day WHERE date = ?', [
        cursor,
      ]);
      if (!row || row.words <= 0) break;
      streak++;
      cursor = addDays(cursor, -1);
    }

    return {
      dailyGoal: goal?.daily_goal ?? null,
      today: history[history.length - 1]!,
      history,
      streak,
    };
  }
}
