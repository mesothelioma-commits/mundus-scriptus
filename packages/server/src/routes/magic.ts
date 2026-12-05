import { MAGIC_ARCHETYPES } from '@wb/core';
import { z } from 'zod';
import type { App } from '../app.js';
import { idParam } from '../app.js';

const createInput = z.object({
  name: z.string().trim().min(1, 'Give it a name').max(200),
  archetype: z.string().default('blank'),
});

export function magicRoutes(app: App) {
  const magic = () => app.state.world.magic;

  app.get('/api/magic/archetypes', async () => ({
    archetypes: MAGIC_ARCHETYPES.map(({ id, label, description }) => ({ id, label, description })),
  }));

  app.get('/api/magic/systems', async () => {
    magic().ensureTypes();
    return { systems: magic().systems() };
  });

  app.post('/api/magic/systems', async (req) => {
    const input = createInput.parse(req.body);
    const system = magic().createSystem(input.name, input.archetype);
    app.state.world.indexMentions();
    return system;
  });

  app.get('/api/magic/systems/:id', async (req) => magic().detail(idParam(req)));

  app.delete('/api/magic/systems/:id', async (req) => {
    magic().deleteSystem(idParam(req));
    app.state.world.indexMentions();
    return { ok: true };
  });
}
