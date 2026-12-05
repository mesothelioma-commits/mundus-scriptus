import { GOVERNMENT_ARCHETYPES } from '@wb/core';
import { z } from 'zod';
import type { App } from '../app.js';
import { idParam } from '../app.js';

const createInput = z.object({
  name: z.string().trim().min(1, 'Give it a name').max(200),
  archetype: z.string().default('blank'),
});

export function governmentRoutes(app: App) {
  const gov = () => app.state.world.governments;

  app.get('/api/governments', async () => {
    gov().ensureTypes();
    return {
      governments: gov().governments(),
      archetypes: GOVERNMENT_ARCHETYPES.map(({ id, label, description }) => ({
        id,
        label,
        description,
      })),
    };
  });

  app.post('/api/governments', async (req) => {
    const input = createInput.parse(req.body);
    const created = gov().createGovernment(input.name, input.archetype);
    app.state.world.indexMentions();
    return created;
  });

  app.get('/api/governments/:id', async (req) => gov().detail(idParam(req)));

  app.delete('/api/governments/:id', async (req) => {
    gov().deleteGovernment(idParam(req));
    app.state.world.indexMentions();
    return { ok: true };
  });
}
