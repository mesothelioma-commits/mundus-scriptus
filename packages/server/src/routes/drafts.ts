import { createDraftInput, restoreDraftInput, updateDraftInput } from '@wb/core';
import type { App } from '../app.js';
import { idParam } from '../app.js';

/** Saved drafts of a book, and copying their text back into the current draft. */
export function draftRoutes(app: App) {
  const d = () => app.state.world.drafts;

  app.get('/api/books/:id/drafts', async (req) => {
    const bookId = idParam(req);
    app.state.world.manuscript.getBook(bookId);
    return { drafts: d().list(bookId) };
  });
  app.post('/api/books/:id/drafts', async (req) =>
    d().create(idParam(req), createDraftInput.parse(req.body ?? {})),
  );
  app.get('/api/drafts/:id', async (req) => d().get(idParam(req)));
  app.patch('/api/drafts/:id', async (req) =>
    d().update(idParam(req), updateDraftInput.parse(req.body)),
  );
  app.delete('/api/drafts/:id', async (req) => {
    d().delete(idParam(req));
    return { ok: true };
  });
  app.post('/api/drafts/:id/restore', async (req) => {
    const result = d().restore(idParam(req), restoreDraftInput.parse(req.body));
    app.state.world.indexMentions(result.sceneIds);
    return result;
  });
}
