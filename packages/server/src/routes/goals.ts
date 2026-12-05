import { z } from 'zod';
import type { App } from '../app.js';

export function goalRoutes(app: App) {
  app.get('/api/goals', async (req) => {
    const { days } = z
      .object({ days: z.coerce.number().int().min(7).max(366).default(30) })
      .parse(req.query);
    return app.state.world.goals.summary(days);
  });

  app.patch('/api/goals', async (req) => {
    const { dailyGoal } = z
      .object({ dailyGoal: z.number().int().positive().max(1_000_000).nullable() })
      .parse(req.body);
    app.state.world.goals.setDailyGoal(dailyGoal);
    return app.state.world.goals.summary();
  });
}
