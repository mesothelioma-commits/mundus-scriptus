import {
  createBookInput,
  createChapterInput,
  createSceneInput,
  reorderInput,
  updateBookInput,
  updateChapterInput,
  updateSceneInput,
} from '@wb/core';
import type { App } from '../app.js';
import { idParam } from '../app.js';

export function manuscriptRoutes(app: App) {
  const m = () => app.state.world.manuscript;

  app.get('/api/binder', async () => ({ books: m().binder() }));

  app.post('/api/books', async (req) => m().createBook(createBookInput.parse(req.body).title));
  app.patch('/api/books/:id', async (req) =>
    m().updateBook(idParam(req), updateBookInput.parse(req.body)),
  );
  app.delete('/api/books/:id', async (req) => {
    m().deleteBook(idParam(req));
    return { ok: true };
  });
  app.post('/api/books/reorder', async (req) => {
    m().reorderBooks(reorderInput.parse(req.body).ids);
    return { ok: true };
  });
  app.get('/api/books/:id/words', async (req) => ({ words: m().bookWordCount(idParam(req)) }));

  app.post('/api/chapters', async (req) => {
    const input = createChapterInput.parse(req.body);
    return m().createChapter(input.bookId, input.title, input.numbered);
  });
  app.patch('/api/chapters/:id', async (req) =>
    m().updateChapter(idParam(req), updateChapterInput.parse(req.body)),
  );
  app.delete('/api/chapters/:id', async (req) => {
    m().deleteChapter(idParam(req));
    return { ok: true };
  });
  app.post('/api/chapters/reorder', async (req) => {
    m().reorderChapters(reorderInput.parse(req.body).ids);
    return { ok: true };
  });

  app.post('/api/scenes', async (req) => {
    const input = createSceneInput.parse(req.body);
    return m().createScene(input.chapterId, input.title);
  });
  app.get('/api/scenes/:id', async (req) => m().getScene(idParam(req)));
  app.patch('/api/scenes/:id', async (req) => {
    const id = idParam(req);
    const input = updateSceneInput.parse(req.body);
    const scene = m().updateScene(id, input);
    if (input.text !== undefined || input.content !== undefined)
      app.state.world.indexMentions([id]);
    return scene;
  });
  app.delete('/api/scenes/:id', async (req) => {
    m().deleteScene(idParam(req));
    return { ok: true };
  });
  app.post('/api/scenes/reorder', async (req) => {
    m().reorderScenes(reorderInput.parse(req.body).ids);
    return { ok: true };
  });
}
