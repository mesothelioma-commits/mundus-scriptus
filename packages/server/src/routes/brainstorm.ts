import { BRAINSTORM_KINDS, createBrainstormInput, updateBrainstormInput } from '@wb/core';
import { z } from 'zod';
import type { App } from '../app.js';
import { idParam } from '../app.js';

/** Brainstorms: idea boards, character workshops, book structures and scene cards. */
export function brainstormRoutes(app: App) {
  const b = () => app.state.world.brainstorms;

  app.get('/api/brainstorm', async (req) => {
    const filter = z
      .object({ kind: z.enum(BRAINSTORM_KINDS).optional(), subjectId: z.string().optional() })
      .parse(req.query);
    return { brainstorms: b().list(filter) };
  });
  app.get('/api/brainstorm/:id', async (req) => b().get(idParam(req)));
  app.post('/api/brainstorm', async (req) => b().create(createBrainstormInput.parse(req.body)));
  app.patch('/api/brainstorm/:id', async (req) =>
    b().update(idParam(req), updateBrainstormInput.parse(req.body)),
  );
  app.delete('/api/brainstorm/:id', async (req) => {
    b().delete(idParam(req));
    return { ok: true };
  });
}
