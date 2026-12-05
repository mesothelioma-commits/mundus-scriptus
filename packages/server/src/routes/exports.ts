import {
  assembleBook,
  BOOK_CSS,
  buildCodexMarkdown,
  buildDocx,
  buildEpub,
  chapterHtml,
  CURRENT,
  type DraftMix,
  DOCX_BOOK_FONTS,
  DOCX_PAGE_SIZES,
  exportWorld,
  importWorld,
  worldFolderName,
} from '@wb/core';
import { z } from 'zod';
import type { App } from '../app.js';
import { idParam } from '../app.js';

/** RFC 6266 filename: ASCII fallback plus the real name for modern clients. */
/** The export choice as `assembleBook` takes it. */
const mixOf = (q: { version?: string; mix: Record<string, string> }): DraftMix => ({
  base: q.version || CURRENT,
  chapters: q.mix,
});

/** " (Draft 1)" for a saved draft, so exports of different versions don't overwrite each other. */
function versionSuffix(app: App, q: { version?: string }): string {
  if (!q.version || q.version === CURRENT) return '';
  return ` (${app.state.world.drafts.get(q.version).name})`;
}

function attachment(name: string) {
  const ascii = name.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '');
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`;
}

export function exportRoutes(app: App) {
  // Imports arrive as raw zip bytes.
  for (const type of ['application/zip', 'application/octet-stream', 'application/x-worldzip']) {
    app.addContentTypeParser(
      type,
      { parseAs: 'buffer', bodyLimit: 1024 * 1024 * 1024 },
      (_req, body, done) => done(null, body),
    );
  }

  app.get('/api/export/world', async (_req, reply) => {
    const world = app.state.world;
    const zip = await exportWorld(world);
    reply.header(
      'content-disposition',
      attachment(`${worldFolderName(world.world.name)}.worldzip`),
    );
    return reply.type('application/zip').send(zip);
  });

  app.post('/api/worlds/import', async (req) => {
    if (!Buffer.isBuffer(req.body))
      throw Object.assign(new Error('Send the archive as a zip file'), { statusCode: 400 });
    const handle = await importWorld(app.state.worldsDir, req.body);
    const opened = app.state.adopt(handle);
    return { current: { world: opened.world, path: opened.dir } };
  });

  app.get('/api/export/codex', async (_req, reply) => {
    const world = app.state.world;
    reply.header(
      'content-disposition',
      attachment(`${worldFolderName(world.world.name)} codex.zip`),
    );
    return reply.type('application/zip').send(await buildCodexMarkdown(world));
  });

  app.get('/api/export/books/:id/epub', async (req, reply) => {
    const q = epubQuery.parse(req.query);
    const id = idParam(req);
    const book = app.state.world.manuscript.getBook(id);
    const epub = await buildEpub(app.state.world, id, {
      language: q.lang,
      numberStyle: q.numbers,
      contents: q.contents !== 'off',
      opening: q.opening,
      cover: q.cover !== 'off',
      mix: mixOf(q),
    });
    reply.header(
      'content-disposition',
      attachment(`${worldFolderName(book.title + versionSuffix(app, q))}.epub`),
    );
    return reply.type('application/epub+zip').send(epub);
  });

  app.get('/api/export/books/:id/docx', async (req, reply) => {
    const q = docxQuery.parse(req.query);
    const id = idParam(req);
    const book = app.state.world.manuscript.getBook(id);
    const docx = await buildDocx(app.state.world, id, {
      layout: q.layout,
      numberStyle: q.numbers,
      contents: q.contents !== 'off',
      pageSize: q.size,
      bookFont: q.font,
      manuscriptFont: q.msFont,
      smallCapsOpening: q.opening !== 'plain',
      rectoChapters: q.recto === 'on',
      cover: q.cover !== 'off',
      mix: mixOf(q),
    });
    const suffix = versionSuffix(app, q) + (q.layout === 'book' ? '' : ' (manuscript)');
    reply.header('content-disposition', attachment(`${worldFolderName(book.title)}${suffix}.docx`));
    return reply
      .type('application/vnd.openxmlformats-officedocument.wordprocessingml.document')
      .send(docx);
  });

  /** A book laid out as HTML for the print (PDF) page, with the same typesetting as the EPUB. */
  app.get('/api/export/books/:id/print', async (req) => {
    const q = epubQuery.parse(req.query);
    const data = assembleBook(app.state.world, idParam(req), {
      numberStyle: q.numbers,
      contents: q.contents !== 'off',
      mix: mixOf(q),
    });
    if (!data) throw Object.assign(new Error('Book not found'), { statusCode: 404 });
    return {
      css: BOOK_CSS,
      title: data.book.title,
      author: data.author,
      details: data.details,
      copyright: data.copyright,
      contents: data.contents,
      chapters: data.chapters.map((c) => ({
        numberText: c.numberText,
        title: c.title,
        tocLabel: c.tocLabel,
        html: chapterHtml(c.scenes),
      })),
    };
  });
}

const numberStyle = z.enum(['words', 'digits', 'bare-words', 'bare-digits', 'none']).optional();
const onOff = z.enum(['on', 'off']).optional();

/** Which version to export: `version` is "current" or a draft id; `mix` maps chapter ids to versions. */
const versionQuery = {
  version: z.string().max(100).optional(),
  mix: z
    .string()
    .max(100_000)
    .optional()
    .transform((s, ctx) => {
      if (!s) return {};
      try {
        return z.record(z.string(), z.string()).parse(JSON.parse(s));
      } catch {
        ctx.addIssue({ code: 'custom', message: 'mix must be a JSON object of chapter ids' });
        return z.NEVER;
      }
    }),
};

const epubQuery = z.object({
  ...versionQuery,
  cover: onOff,
  lang: z.string().max(20).optional(),
  numbers: numberStyle,
  contents: onOff,
  opening: z.enum(['small-caps', 'drop-cap', 'plain']).optional(),
});

const docxQuery = z.object({
  ...versionQuery,
  cover: onOff,
  layout: z.enum(['manuscript', 'book']).default('manuscript'),
  numbers: numberStyle,
  contents: onOff,
  size: z.enum(Object.keys(DOCX_PAGE_SIZES) as [keyof typeof DOCX_PAGE_SIZES]).optional(),
  font: z.enum(DOCX_BOOK_FONTS).optional(),
  msFont: z.enum(['Times New Roman', 'Courier New']).optional(),
  opening: z.enum(['small-caps', 'plain']).optional(),
  recto: onOff,
});
