import {
  createCommentInput,
  updateCommentInput,
  worldHighlightsSchema,
  worldToolsSchema,
} from '@wb/core';
import { z } from 'zod';
import type { App } from '../app.js';
import { idParam } from '../app.js';

/** Comments on manuscript text, which tools a world uses, and how names are highlighted. */
export function commentRoutes(app: App) {
  const c = () => app.state.world.comments;

  app.get('/api/comments', async (req) => {
    const { sceneId } = z.object({ sceneId: z.string().optional() }).parse(req.query);
    return { comments: c().list(sceneId) };
  });
  app.post('/api/comments', async (req) => c().create(createCommentInput.parse(req.body)));
  app.patch('/api/comments/:id', async (req) =>
    c().update(idParam(req), updateCommentInput.parse(req.body)),
  );
  app.delete('/api/comments/:id', async (req) => {
    c().delete(idParam(req));
    return { ok: true };
  });

  app.get('/api/tools', async () => app.state.world.tools);
  app.put('/api/tools', async (req) => app.state.world.setTools(worldToolsSchema.parse(req.body)));

  app.get('/api/highlights', async () => app.state.world.highlights);
  app.put('/api/highlights', async (req) =>
    app.state.world.setHighlights(worldHighlightsSchema.parse(req.body)),
  );
}
