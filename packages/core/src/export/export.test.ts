import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { tempDir, tempWorld } from '../test/helpers.js';
import { ConflictError } from '../errors.js';
import { buildCodexMarkdown } from './codexMarkdown.js';
import { buildEpub } from './epub.js';
import { buildDocx } from './docx.js';
import { exportWorld, importWorld } from './worldArchive.js';

const IMG = '00000000-0000-4000-8000-000000000000.png';
const doc = (text: string) => ({
  type: 'doc',
  content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
});

function richWorld() {
  const w = tempWorld('fantasy', 'Hollowmere');
  const book = w.manuscript.binder()[0]!;
  const scene = book.chapters[0]!.scenes[0]!;
  const ysolde = w.codex.createEntry({
    type: 'character',
    name: 'Ysolde Varr',
    aliases: ['Ysolde'],
    fields: { age: '34' },
  });
  const coast = w.codex.createEntry({ type: 'region', name: 'Salt Coast' });
  w.codex.createEntry({ type: 'settlement', name: 'Caer Linnet', parentId: coast.id });
  w.codex.createRelation({ fromId: ysolde.id, toId: coast.id, label: 'exiled from' });
  w.manuscript.updateScene(scene.id, {
    content: doc('Ysolde rode along the Salt Coast.'),
    text: 'Ysolde rode along the Salt Coast.',
  });
  const ch2 = w.manuscript.createChapter(book.id, 'The Drowned Bell');
  const s2 = w.manuscript.createScene(ch2.id, 'Bells');
  w.manuscript.updateScene(s2.id, {
    content: doc('Thirteen bells & one silence.'),
    text: 'Thirteen bells & one silence.',
  });
  w.manuscript.createScene(ch2.id, 'Empty');
  w.magic.createSystem('Tidewright', 'elemental');
  writeFileSync(join(w.assetsDir, IMG), Buffer.from([1, 2, 3]));
  const map = w.maps.createMap({ name: 'Coast', image: IMG, width: 100, height: 80 });
  w.maps.createPin({ mapId: map.id, x: 10, y: 20, entryId: coast.id });
  w.goals.setDailyGoal(1000);
  w.timeline.ensureSetup();
  w.economy.ensureSetup('fantasy');
  w.indexMentions();
  return { w, book };
}

const dump = (w: ReturnType<typeof tempWorld>) =>
  Object.fromEntries(
    [
      'world',
      'entry_template',
      'entry',
      'book',
      'chapter',
      'scene',
      'relation',
      'mention',
      'writing_day',
      'map',
      'map_pin',
      'calendar',
      'world_data',
    ].map((t) => [t, w.db.all(`SELECT * FROM ${t} ORDER BY 1`)]),
  );

describe('world archive', () => {
  it('round-trips a world exactly, including images and search', async () => {
    const { w } = richWorld();
    const zip = await exportWorld(w);
    const copy = await importWorld(tempDir(), zip);
    try {
      expect(dump(copy)).toEqual(dump(w));
      expect(copy.dir).not.toBe(w.dir);
      expect(copy.search('thirteen').map((h) => h.title)).toEqual(['Bells']);
      expect(copy.search('ysol', { kind: 'entry' }).map((h) => h.title)).toEqual(['Ysolde Varr']);
      expect(readFileSync(join(copy.assetsDir, IMG))).toEqual(Buffer.from([1, 2, 3]));
    } finally {
      copy.close();
    }
  });

  it('refuses files that are not world archives', async () => {
    await expect(importWorld(tempDir(), Buffer.from('not a zip'))).rejects.toThrow(ConflictError);
    const zip = new JSZip();
    zip.file('world.json', JSON.stringify({ format: 'other' }));
    await expect(
      importWorld(tempDir(), await zip.generateAsync({ type: 'nodebuffer' })),
    ).rejects.toThrow(ConflictError);
  });

  it('still imports archives exported under the old Worldbuilder name', async () => {
    const { w } = richWorld();
    const zip = await JSZip.loadAsync(await exportWorld(w));
    const json = JSON.parse(await zip.file('world.json')!.async('string'));
    expect(json.format).toBe('mundus-scriptus-world');
    json.format = 'worldbuilder-world';
    zip.file('world.json', JSON.stringify(json));
    const copy = await importWorld(tempDir(), await zip.generateAsync({ type: 'nodebuffer' }));
    expect(copy.search('ysol', { kind: 'entry' }).map((h) => h.title)).toEqual(['Ysolde Varr']);
    copy.close();
  });

  it('refuses archives from a newer version', async () => {
    const zip = new JSZip();
    zip.file(
      'world.json',
      JSON.stringify({ format: 'worldbuilder-world', schemaVersion: 999, tables: {} }),
    );
    await expect(
      importWorld(tempDir(), await zip.generateAsync({ type: 'nodebuffer' })),
    ).rejects.toThrow(/newer version/);
  });

  it('ignores unknown columns and unsafe asset names', async () => {
    const { w } = richWorld();
    const zip = await JSZip.loadAsync(await exportWorld(w));
    const json = JSON.parse(await zip.file('world.json')!.async('string'));
    json.tables.entry[0].future_column = 'x';
    zip.file('world.json', JSON.stringify(json));
    zip.file('assets/../../evil.png', 'x');
    const copy = await importWorld(tempDir(), await zip.generateAsync({ type: 'nodebuffer' }));
    expect(copy.codex.entries().length).toBe(w.codex.entries().length);
    copy.close();
  });
});

describe('EPUB', () => {
  it('builds a valid EPUB structure with chapters, skipping empty scenes', async () => {
    const { w, book } = richWorld();
    w.manuscript.updateBook(book.id, { details: { author: 'A. Writer' } });
    const zip = await JSZip.loadAsync(await buildEpub(w, book.id));
    const names = Object.keys(zip.files);
    expect(names[0]).toBe('mimetype');
    expect(await zip.file('mimetype')!.async('string')).toBe('application/epub+zip');
    expect(names).toEqual(
      expect.arrayContaining([
        'META-INF/container.xml',
        'OEBPS/content.opf',
        'OEBPS/nav.xhtml',
        'OEBPS/toc.ncx',
        'OEBPS/title.xhtml',
        'OEBPS/copyright.xhtml',
        'OEBPS/chapter-001.xhtml',
        'OEBPS/chapter-002.xhtml',
      ]),
    );
    const opf = await zip.file('OEBPS/content.opf')!.async('string');
    expect(opf).toContain('<dc:title id="title">Book one</dc:title>');
    expect(opf).toContain('<dc:creator id="author">A. Writer</dc:creator>');
    // Chapters are numbered by the app; the writer's title sits under the number.
    const ch1 = await zip.file('OEBPS/chapter-001.xhtml')!.async('string');
    expect(ch1).toContain('<h1 class="chapter-title">Chapter One</h1>');
    const ch2 = await zip.file('OEBPS/chapter-002.xhtml')!.async('string');
    expect(ch2).toContain('<p class="chapter-number">Chapter Two</p>');
    expect(ch2).toContain('<h1 class="chapter-title">The Drowned Bell</h1>');
    expect(ch2).toContain('Thirteen bells &amp; one silence.');
    expect(ch2).not.toContain('scene-break'); // the empty second scene adds no break
    const copyright = await zip.file('OEBPS/copyright.xhtml')!.async('string');
    expect(copyright).toContain(`Copyright © ${new Date().getFullYear()} A. Writer`);
    expect(copyright).toContain('All rights reserved.');
    expect(copyright).toContain('This is a work of fiction.');
  });

  it('adds front and back matter, a cover and series metadata from the book details', async () => {
    const { w, book } = richWorld();
    writeFileSync(join(w.assetsDir, IMG), Buffer.from('png'));
    w.manuscript.updateBook(book.id, {
      details: {
        author: 'A. Writer',
        subtitle: 'A Tale of Tides',
        seriesName: 'The Salt Cycle',
        seriesNumber: '2',
        copyrightYear: '2027',
        publisher: 'Gull Press',
        isbn: '978-1-23456-789-7',
        dedication: 'For the drowned.',
        epigraph: 'The sea remembers.',
        epigraphSource: 'Old saying',
        acknowledgments: 'Thanks to everyone.',
        aboutAuthor: 'A. Writer lives by the sea.',
        alsoBy: 'The First Tide\nThe Second Tide',
        cover: IMG,
      },
    });
    const zip = await JSZip.loadAsync(await buildEpub(w, book.id, { numberStyle: 'digits' }));
    const names = Object.keys(zip.files);
    for (const f of [
      'cover.xhtml',
      'images/cover.png',
      'dedication.xhtml',
      'epigraph.xhtml',
      'acknowledgments.xhtml',
      'about.xhtml',
      'also-by.xhtml',
    ])
      expect(names).toContain(`OEBPS/${f}`);
    const opf = await zip.file('OEBPS/content.opf')!.async('string');
    expect(opf).toContain('properties="cover-image"');
    expect(opf).toContain('<dc:publisher>Gull Press</dc:publisher>');
    expect(opf).toContain('urn:isbn:9781234567897');
    expect(opf).toContain('<meta refines="#series" property="group-position">2</meta>');
    // Reading order: cover, title, copyright, dedication, epigraph, contents, chapters, back.
    const spine = [...opf.matchAll(/<itemref idref="([^"]+)"/g)].map((m) => m[1]);
    expect(spine).toEqual([
      'cover',
      'titlepage',
      'copyright',
      'dedication',
      'epigraph',
      'nav',
      'ch1',
      'ch2',
      'acknowledgments',
      'about',
      'alsoby',
    ]);
    // The cover is the first page a reader opens to, not skipped over.
    expect(opf).not.toContain('linear="no"');
    expect(opf).toContain('<reference type="cover"');
    const noCover = await JSZip.loadAsync(await buildEpub(w, book.id, { cover: false }));
    expect(Object.keys(noCover.files)).not.toContain('OEBPS/cover.xhtml');
    const title = await zip.file('OEBPS/title.xhtml')!.async('string');
    expect(title).toContain('Book 2 of The Salt Cycle');
    expect(title).toContain('A Tale of Tides');
    const copyright = await zip.file('OEBPS/copyright.xhtml')!.async('string');
    expect(copyright).toContain('Copyright © 2027 A. Writer');
    expect(copyright).toContain('Published by Gull Press');
    const nav = await zip.file('OEBPS/nav.xhtml')!.async('string');
    expect(nav).toContain('Chapter 2: The Drowned Bell');
  });

  it('opens a chapter on its first paragraph of prose, after any epigraph', async () => {
    const { w, book } = richWorld();
    const scene = w.manuscript.binder()[0]!.chapters[0]!.scenes[0]!;
    const P = (text: string, variant?: string) => ({
      type: 'paragraph',
      attrs: variant ? { variant } : {},
      content: [{ type: 'text', text }],
    });
    w.manuscript.updateScene(scene.id, {
      content: {
        type: 'doc',
        content: [P('The sea remembers.', 'epigraph'), P('— A saying', 'attribution'), P('Prose.')],
      },
      text: 'x',
    });
    const zip = await JSZip.loadAsync(await buildEpub(w, book.id));
    const ch1 = await zip.file('OEBPS/chapter-001.xhtml')!.async('string');
    expect(ch1).toContain('<p class="v-epigraph">The sea remembers.</p>');
    expect(ch1).toContain('<p class="first">Prose.</p>');
    expect(ch1).toContain('class="opening-small-caps"');
  });

  it('skips unnumbered chapters when numbering', async () => {
    const { w, book } = richWorld();
    const prologue = w.manuscript.createChapter(book.id, 'Prologue', false);
    const s = w.manuscript.createScene(prologue.id, '');
    w.manuscript.updateScene(s.id, { content: doc('Before.'), text: 'Before.' });
    const ids = w.manuscript.binder()[0]!.chapters.map((c) => c.id);
    w.manuscript.reorderChapters([prologue.id, ...ids.filter((id) => id !== prologue.id)]);
    const zip = await JSZip.loadAsync(await buildEpub(w, book.id));
    const nav = await zip.file('OEBPS/nav.xhtml')!.async('string');
    expect([...nav.matchAll(/<li><a href="[^"]+">([^<]+)<\/a><\/li>/g)].map((m) => m[1])).toEqual([
      'Prologue',
      'Chapter One',
      'Chapter Two: The Drowned Bell',
    ]);
  });
});

describe('Word export', () => {
  async function unpack(buf: Buffer) {
    const zip = await JSZip.loadAsync(buf);
    for (const f of ['[Content_Types].xml', '_rels/.rels', 'word/document.xml', 'word/styles.xml'])
      expect(zip.file(f), f).toBeTruthy();
    // Every XML part is well formed.
    for (const name of Object.keys(zip.files).filter((n) => /\.(xml|rels)$/.test(n))) {
      checkXml(name, await zip.file(name)!.async('string'));
    }
    return { zip, xml: await zip.file('word/document.xml')!.async('string') };
  }

  it('lays a manuscript out in standard manuscript format', async () => {
    const { w, book } = richWorld();
    w.manuscript.updateBook(book.id, {
      details: { author: 'Ann Writer', legalName: 'Ann Q. Writer', email: 'ann@example.com' },
    });
    const { zip, xml } = await unpack(await buildDocx(w, book.id, { layout: 'manuscript' }));
    expect(xml).toContain('Ann Q. Writer');
    expect(xml).toContain('about 100 words');
    expect(xml).toContain('by Ann Writer');
    expect(xml).toContain('Chapter Two');
    expect(xml).toContain('The Drowned Bell');
    expect(xml).toContain('Thirteen bells &amp; one silence.');
    const styles = await zip.file('word/styles.xml')!.async('string');
    expect(styles).toContain('w:ascii="Times New Roman"');
    expect(styles).toContain('w:line="480"'); // double-spaced
    const header = await zip.file('word/header1.xml')!.async('string');
    expect(header).toContain('Writer / BOOK ONE / ');
    expect(header).toContain('PAGE');
  });

  it('lays a book out with front matter, a section per chapter and running heads', async () => {
    const { w, book } = richWorld();
    w.manuscript.updateBook(book.id, { details: { author: 'Ann Writer', dedication: 'For Mo.' } });
    const { zip, xml } = await unpack(
      await buildDocx(w, book.id, { layout: 'book', pageSize: '6x9' }),
    );
    expect(xml).toContain('For Mo.');
    expect(xml).toContain('Copyright ©');
    expect(xml).toContain('<w:pgSz w:w="8640" w:h="12960"/>');
    expect(xml).toContain('<w:titlePg/>');
    expect(xml).toContain('<w:pgNumType w:start="1"/>');
    expect(xml).toContain('<w:smallCaps/>'); // the chapter opening
    expect(await zip.file('word/settings.xml')!.async('string')).toContain(
      '<w:evenAndOddHeaders/>',
    );
  });

  it('opens a book-layout document on its cover, sized to the page', async () => {
    const { w, book } = richWorld();
    // Just enough of a PNG for its size to be read: 1600 × 2560.
    const png = Buffer.alloc(64);
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(png);
    png.write('IHDR', 12, 'ascii');
    png.writeUInt32BE(1600, 16);
    png.writeUInt32BE(2560, 20);
    writeFileSync(join(w.assetsDir, IMG), png);
    w.manuscript.updateBook(book.id, { details: { cover: IMG } });
    const { zip, xml } = await unpack(await buildDocx(w, book.id, { layout: 'book' }));
    expect(Object.keys(zip.files)).toContain('word/media/image1.png');
    expect(await zip.file('[Content_Types].xml')!.async('string')).toContain(
      '<Default Extension="png" ContentType="image/png"/>',
    );
    expect(await zip.file('word/_rels/document.xml.rels')!.async('string')).toContain(
      'Target="media/image1.png"',
    );
    // The cover comes before the title page, on a page of its own with no margins.
    expect(xml.indexOf('<w:drawing>')).toBeLessThan(xml.indexOf('Book one'));
    expect(xml).toContain('w:top="0" w:right="0" w:bottom="0" w:left="0"');
    const [, cx, cy] = xml.match(/<wp:extent cx="(\d+)" cy="(\d+)"/)!;
    expect(Number(cx) / Number(cy)).toBeCloseTo(1600 / 2560, 2);
    // Manuscripts never carry a cover; and it can be left out.
    const ms = await unpack(await buildDocx(w, book.id, { layout: 'manuscript' }));
    expect(ms.xml).not.toContain('<w:drawing>');
    const plain = await unpack(await buildDocx(w, book.id, { layout: 'book', cover: false }));
    expect(plain.xml).not.toContain('<w:drawing>');
  });
});

/** A small well-formedness check: tags open and close in order. */
function checkXml(name: string, text: string) {
  const stack: string[] = [];
  const body = text.replace(/<\?xml[^>]*\?>/, '');
  for (const m of body.matchAll(/<(\/?)([A-Za-z_][\w:.-]*)(?:\s[^>]*?)?(\/?)>/g)) {
    const [, close, tag, self] = m;
    if (self) continue;
    if (close) {
      if (stack.pop() !== tag) throw new Error(`${name}: unbalanced </${tag}>`);
    } else stack.push(tag!);
  }
  if (stack.length) throw new Error(`${name}: unclosed <${stack.pop()}>`);
}

describe('codex markdown', () => {
  it('writes one file per entry with fields and relationships resolved to names', async () => {
    const { w } = richWorld();
    const zip = await JSZip.loadAsync(await buildCodexMarkdown(w));
    const ysolde = await zip.file('Characters/Ysolde Varr.md')!.async('string');
    expect(ysolde).toContain('# Ysolde Varr');
    expect(ysolde).toContain('Also known as: Ysolde');
    expect(ysolde).toContain('- exiled from Salt Coast');
    expect(await zip.file('Settlements/Caer Linnet.md')!.async('string')).toContain(
      'Part of: Salt Coast',
    );
  });
});
