import { createEntryInput, createRelationInput, templateInput, updateEntryInput } from '@wb/core';
import { z } from 'zod';
import type { App } from '../app.js';
import { idParam } from '../app.js';

const listQuery = z.object({
  type: z.string().optional(),
  parentId: z.string().optional(),
});

const searchQuery = z.object({
  q: z.string().default(''),
  kind: z.enum(['entry', 'scene']).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export function codexRoutes(app: App) {
  const c = () => app.state.world.codex;

  app.get('/api/templates', async () => ({ templates: c().templates() }));
  app.post('/api/templates', async (req) => c().createTemplate(templateInput.parse(req.body)));
  app.put('/api/templates/:type', async (req) => {
    const { type } = z.object({ type: z.string() }).parse(req.params);
    return c().updateTemplate(type, templateInput.parse(req.body));
  });
  app.delete('/api/templates/:type', async (req) => {
    const { type } = z.object({ type: z.string() }).parse(req.params);
    c().deleteTemplate(type);
    return { ok: true };
  });
  app.post('/api/templates/reorder', async (req) => {
    c().reorderTemplates(z.object({ types: z.array(z.string()) }).parse(req.body).types);
    return { ok: true };
  });

  app.get('/api/entries', async (req) => {
    const q = listQuery.parse(req.query);
    return {
      entries: c().entries({ type: q.type, parentId: q.parentId === 'root' ? null : q.parentId }),
    };
  });
  app.get('/api/entries/:id', async (req) => {
    const id = idParam(req);
    return {
      entry: c().getEntry(id),
      relations: c().relationsFor(id),
      appearances: c().appearances(id),
      children: c().entries({ parentId: id }),
      maps: app.state.world.maps.pinsForEntry(id),
    };
  });
  // Names and aliases decide what counts as a mention, so changing them reindexes scenes.
  const reindex = () => app.state.world.indexMentions();

  app.post('/api/entries', async (req) => {
    const entry = c().createEntry(createEntryInput.parse(req.body));
    reindex();
    return entry;
  });
  app.patch('/api/entries/:id', async (req) => {
    const input = updateEntryInput.parse(req.body);
    const entry = c().updateEntry(idParam(req), input);
    if (input.name !== undefined || input.aliases !== undefined) reindex();
    return entry;
  });
  app.delete('/api/entries/:id', async (req) => {
    c().deleteEntry(idParam(req));
    return { ok: true };
  });

  app.post('/api/relations', async (req) =>
    c().createRelation(createRelationInput.parse(req.body)),
  );
  app.delete('/api/relations/:id', async (req) => {
    c().deleteRelation(idParam(req));
    return { ok: true };
  });

  app.get('/api/search', async (req) => {
    const q = searchQuery.parse(req.query);
    return { hits: app.state.world.search(q.q, { kind: q.kind, limit: q.limit }) };
  });
}
