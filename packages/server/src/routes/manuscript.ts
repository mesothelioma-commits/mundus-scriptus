import {
  createBookInput,
  createChapterInput,
  createSceneInput,
  reorderInput,
  updateBookInput,
  updateChapterInput,
  updateSceneInput,
} from '@wb/core';
import { createHash } from 'node:crypto';
import type { Scene } from '@wb/core';
import { z } from 'zod';
import type { App } from '../app.js';
import { idParam } from '../app.js';

const baseInput = z.object({ baseContentHash: z.string().max(100).optional() });

/** A scene with a fingerprint of its text, which the page sends back when it saves. */
export function withHash(scene: Scene): Scene {
  const contentHash = createHash('sha256')
    .update(JSON.stringify(scene.content ?? null))
    .digest('base64url')
    .slice(0, 22);
  return { ...scene, contentHash };
}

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
  app.get('/api/scenes/:id', async (req) => withHash(m().getScene(idParam(req))));
  app.patch('/api/scenes/:id', async (req, reply) => {
    const id = idParam(req);
    const input = updateSceneInput.parse(req.body);
    // The text the page started from. If another device has saved different text since,
    // refuse rather than overwrite it; the page asks the writer what to keep.
    const { baseContentHash } = baseInput.parse(req.body);
    if (baseContentHash && input.content !== undefined) {
      const now = withHash(m().getScene(id));
      if (now.contentHash !== baseContentHash) {
        return reply.code(409).send({
          error: 'scene_conflict',
          message: 'This scene was changed on another device',
          scene: now,
        });
      }
    }
    const scene = m().updateScene(id, input);
    if (input.text !== undefined || input.content !== undefined)
      app.state.world.indexMentions([id]);
    return withHash(scene);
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
