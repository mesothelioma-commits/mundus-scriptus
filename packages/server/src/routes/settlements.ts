import type { App } from '../app.js';
import { idParam } from '../app.js';

export function settlementRoutes(app: App) {
  const st = () => app.state.world.settlements;

  app.get('/api/settlements', async () => {
    st().ensureTypes();
    return {
      settlements: st().settlements(),
      settlementType: st().settlementType(),
      genre: app.state.world.world.genre,
    };
  });

  app.get('/api/settlements/:id', async (req) => st().detail(idParam(req)));
}
