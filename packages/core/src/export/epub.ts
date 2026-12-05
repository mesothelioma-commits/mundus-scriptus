import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import JSZip from 'jszip';
import { docToHtml, escapeXml } from '../shared/text/docToHtml.js';
import type { WorldHandle } from '../world/world.js';
import { assembleBook, lines, paragraphs, type BookExportOptions } from './book.js';

export type OpeningStyle = 'small-caps' | 'drop-cap' | 'plain';

export interface EpubOptions extends BookExportOptions {
  language?: string;
  /** How each chapter's first paragraph is set. */
  opening?: OpeningStyle;
}

const SCENE_BREAK = '<p class="scene-break" role="separator">⁂</p>';

/** Typesetting shared by the EPUB and the print (PDF) layout: a novel's conventions. */
export const BOOK_CSS = `
body { font-family: Georgia, "Times New Roman", serif; line-height: 1.45; margin: 0 4%; }
p { margin: 0; text-indent: 1.5em; text-align: justify; hyphens: auto; -webkit-hyphens: auto; widows: 2; orphans: 2; }
h2 { font-size: 1.25em; font-weight: normal; font-style: italic; text-align: center; margin: 1.6em 0 0.8em; }
h3, h4, h5, h6 { font-size: 1.05em; font-weight: normal; font-style: italic; margin: 1.4em 0 0.6em; }
.chapter-head { margin: 3.5em 0 2.5em; text-align: center; }
.chapter-number { font-size: 0.85em; letter-spacing: 0.18em; text-transform: uppercase; text-align: center; text-indent: 0; margin: 0 0 0.75em; }
h1.chapter-title { font-size: 1.6em; font-weight: normal; line-height: 1.25; margin: 0; text-align: center; }
.chapter-body p.first, h2 + p, h3 + p, h4 + p, .scene-break + p, .v-epigraph + p, .v-attribution + p, blockquote p, .v-no-indent, .v-opening { text-indent: 0; }
.opening-small-caps .chapter-body p.first::first-line, .v-opening::first-line { font-variant: small-caps; letter-spacing: 0.04em; }
.opening-drop-cap .chapter-body p.first::first-letter { float: left; font-size: 3.3em; line-height: 0.82; margin: 0.06em 0.08em 0 0; }
.scene-break { text-align: center; text-indent: 0; margin: 1.1em 0; }
blockquote { margin: 1em 2em; }
.v-epigraph { font-style: italic; margin: 0 2.5em; text-indent: 0; text-align: left; }
.v-letter { margin: 0 2em; text-indent: 0; text-align: left; }
.v-verse { margin: 0 2.5em; text-indent: 0; text-align: left; hyphens: none; }
.v-attribution { text-align: right; text-indent: 0; margin-top: 0.3em; }
.align-center { text-align: center; text-indent: 0; }
.align-right { text-align: right; text-indent: 0; }
.align-justify { text-align: justify; }
.title-page { text-align: center; margin-top: 22%; }
.title-page p { text-align: center; text-indent: 0; }
h1.book-title { font-size: 2.3em; font-weight: normal; line-height: 1.15; margin: 0 0 0.4em; }
.subtitle { font-size: 1.15em; font-style: italic; margin-bottom: 0.8em; }
.series { font-size: 0.95em; margin-bottom: 2.5em; }
.author { font-size: 1.3em; letter-spacing: 0.05em; margin-top: 2.5em; }
.publisher { font-size: 0.9em; margin-top: 5em; letter-spacing: 0.08em; text-transform: uppercase; }
.copyright-page { font-size: 0.8em; margin-top: 30%; }
.copyright-page p { text-indent: 0; text-align: left; margin: 0 0 0.9em; hyphens: none; }
.dedication { margin-top: 30%; text-align: center; }
.dedication p { text-align: center; text-indent: 0; font-style: italic; }
.epigraph-page { margin: 28% 12% 0; }
.epigraph-page p { text-indent: 0; text-align: left; font-style: italic; }
.epigraph-page p.epigraph-source { text-align: right; font-style: normal; margin-top: 0.6em; }
.toc h1, .back h1, .also-by h1 { font-size: 1.4em; font-weight: normal; text-align: center; margin: 3em 0 1.5em; }
.toc ol { list-style: none; padding: 0; margin: 0; }
.toc li { margin: 0.45em 0; }
.toc a { text-decoration: none; color: inherit; }
.back p { margin-bottom: 0; }
.also-by p { text-align: center; text-indent: 0; font-style: italic; margin: 0.3em 0; }
.cover { text-align: center; margin: 0; padding: 0; }
.cover img { max-width: 100%; max-height: 100%; height: 100vh; object-fit: contain; }
`.trim();

const xhtml = (
  title: string,
  body: string,
  lang: string,
  bodyClass = '',
) => `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${lang}" lang="${lang}">
<head>
<meta charset="UTF-8"/>
<title>${escapeXml(title)}</title>
<link rel="stylesheet" type="text/css" href="style.css"/>
</head>
<body${bodyClass ? ` class="${bodyClass}"` : ''}>
${body}
</body>
</html>
`;

/** Free text as paragraphs: blank lines split paragraphs, single newlines become breaks. */
export const textToHtml = (s: string, cls = '') =>
  paragraphs(s)
    .map(
      (p) => `<p${cls ? ` class="${cls}"` : ''}>${p.split('\n').map(escapeXml).join('<br/>')}</p>`,
    )
    .join('\n');

/** A chapter's scenes as one run of HTML, separated by scene breaks. */
export const chapterHtml = (scenes: unknown[]) =>
  scenes
    .map(docToHtml)
    .join(`\n${SCENE_BREAK}\n`)
    // The chapter's first paragraph of prose (not an epigraph or other styled paragraph) is
    // set flush, with the opening small capitals or drop capital.
    .replace(/<p(?: class="(align-[a-z]+)")?>/, (_m, align?: string) =>
      align ? `<p class="first ${align}">` : '<p class="first">',
    );

/** The heading block that opens a chapter. */
export function chapterHeadHtml(c: { numberText: string; title: string }) {
  if (c.numberText && c.title)
    return `<header class="chapter-head"><p class="chapter-number">${escapeXml(c.numberText)}</p><h1 class="chapter-title">${escapeXml(c.title)}</h1></header>`;
  return `<header class="chapter-head"><h1 class="chapter-title">${escapeXml(c.numberText || c.title || 'Untitled')}</h1></header>`;
}

const IMAGE_TYPES: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
};

/** Build an EPUB 3 file (with an EPUB 2 table of contents for older readers). */
export async function buildEpub(
  world: WorldHandle,
  bookId: string,
  opts: EpubOptions = {},
): Promise<Buffer> {
  const data = assembleBook(world, bookId, opts);
  if (!data) throw new Error('Book not found');
  const { book, details, chapters, author } = data;
  const lang = (opts.language || 'en').replace(/[^a-zA-Z-]/g, '') || 'en';
  const opening = opts.opening ?? 'small-caps';
  const title = book.title;
  const id = `urn:uuid:${book.id}`;
  const modified = new Date().toISOString().replace(/\.\d+Z$/, 'Z');

  /** Spine items in reading order. */
  const pages: {
    id: string;
    file: string;
    title: string;
    body: string;
    cls?: string;
    type?: string;
    linear?: boolean;
  }[] = [];
  const manifestExtra: string[] = [];
  const zip = new JSZip();

  // Cover
  const coverFile = opts.cover !== false && details.cover && join(world.assetsDir, details.cover);
  if (coverFile && existsSync(coverFile)) {
    const ext = details.cover!.split('.').pop()!;
    zip.file(`OEBPS/images/cover.${ext}`, readFileSync(coverFile));
    manifestExtra.push(
      `<item id="cover-image" href="images/cover.${ext}" media-type="${IMAGE_TYPES[ext]}" properties="cover-image"/>`,
    );
    pages.push({
      id: 'cover',
      file: 'cover.xhtml',
      title: 'Cover',
      type: 'cover',
      body: `<section class="cover" epub:type="cover"><img src="images/cover.${ext}" alt="${escapeXml(title)}"/></section>`,
    });
  }

  // Title page
  const series = details.seriesName.trim()
    ? `${details.seriesNumber.trim() ? `Book ${escapeXml(details.seriesNumber.trim())} of ` : ''}${escapeXml(details.seriesName.trim())}`
    : '';
  pages.push({
    id: 'titlepage',
    file: 'title.xhtml',
    title,
    type: 'titlepage',
    body: `<section class="title-page" epub:type="titlepage">
<h1 class="book-title">${escapeXml(title)}</h1>
${details.subtitle.trim() ? `<p class="subtitle">${escapeXml(details.subtitle.trim())}</p>` : ''}
${series ? `<p class="series">${series}</p>` : ''}
${author ? `<p class="author">${escapeXml(author)}</p>` : ''}
${details.publisher.trim() ? `<p class="publisher">${escapeXml(details.publisher.trim())}</p>` : ''}
</section>`,
  });

  // Copyright
  pages.push({
    id: 'copyright',
    file: 'copyright.xhtml',
    title: 'Copyright',
    type: 'copyright-page',
    body: `<section class="copyright-page" epub:type="copyright-page">\n${data.copyright.map((l) => `<p>${escapeXml(l)}</p>`).join('\n')}\n</section>`,
  });

  if (details.dedication.trim())
    pages.push({
      id: 'dedication',
      file: 'dedication.xhtml',
      title: 'Dedication',
      type: 'dedication',
      body: `<section class="dedication" epub:type="dedication">\n${textToHtml(details.dedication)}\n</section>`,
    });

  if (details.epigraph.trim())
    pages.push({
      id: 'epigraph',
      file: 'epigraph.xhtml',
      title: 'Epigraph',
      type: 'epigraph',
      body: `<section class="epigraph-page" epub:type="epigraph">\n${textToHtml(details.epigraph)}\n${details.epigraphSource.trim() ? `<p class="epigraph-source">— ${escapeXml(details.epigraphSource.trim())}</p>` : ''}\n</section>`,
    });

  const files = chapters.map((c, i) => ({
    ...c,
    id: `ch${i + 1}`,
    file: `chapter-${String(i + 1).padStart(3, '0')}.xhtml`,
  }));

  // Back matter
  const back: typeof pages = [];
  if (details.acknowledgments.trim())
    back.push({
      id: 'acknowledgments',
      file: 'acknowledgments.xhtml',
      title: 'Acknowledgments',
      type: 'acknowledgments',
      body: `<section class="back" epub:type="acknowledgments"><h1>Acknowledgments</h1>\n${textToHtml(details.acknowledgments)}\n</section>`,
    });
  if (details.aboutAuthor.trim())
    back.push({
      id: 'about',
      file: 'about.xhtml',
      title: 'About the Author',
      type: 'contributors',
      body: `<section class="back" epub:type="contributors"><h1>About the Author</h1>\n${textToHtml(details.aboutAuthor)}\n</section>`,
    });
  if (details.alsoBy.trim())
    back.push({
      id: 'alsoby',
      file: 'also-by.xhtml',
      title: `Also by ${author || 'the Author'}`,
      type: 'other-credits',
      body: `<section class="also-by" epub:type="other-credits"><h1>Also by ${escapeXml(author || 'the Author')}</h1>\n${lines(
        details.alsoBy,
      )
        .map((l) => `<p>${escapeXml(l)}</p>`)
        .join('\n')}\n</section>`,
    });

  const tocItems = [
    ...files.map((f) => ({ file: f.file, label: f.tocLabel })),
    ...back.map((b) => ({ file: b.file, label: b.title })),
  ];
  const firstChapter = files[0]?.file ?? 'title.xhtml';

  // The mimetype file must come first and be stored uncompressed.
  zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' });
  zip.file(
    'META-INF/container.xml',
    `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles>
</container>
`,
  );
  zip.file('OEBPS/style.css', BOOK_CSS);
  for (const p of [...pages, ...back])
    zip.file(`OEBPS/${p.file}`, xhtml(p.title, p.body, lang, p.cls));
  for (const f of files) {
    zip.file(
      `OEBPS/${f.file}`,
      xhtml(
        f.tocLabel,
        `<section epub:type="chapter" class="chapter">\n${chapterHeadHtml(f)}\n<div class="chapter-body">\n${chapterHtml(f.scenes)}\n</div>\n</section>`,
        lang,
        `opening-${opening}`,
      ),
    );
  }
  zip.file(
    'OEBPS/nav.xhtml',
    xhtml(
      'Contents',
      `<nav epub:type="toc" id="toc" class="toc"><h1>Contents</h1><ol>${tocItems.map((t) => `<li><a href="${t.file}">${escapeXml(t.label)}</a></li>`).join('')}</ol></nav>
<nav epub:type="landmarks" id="landmarks" hidden="hidden"><ol>
${pages.some((p) => p.id === 'cover') ? '<li><a epub:type="cover" href="cover.xhtml">Cover</a></li>' : ''}
<li><a epub:type="titlepage" href="title.xhtml">Title Page</a></li>
<li><a epub:type="toc" href="nav.xhtml">Contents</a></li>
<li><a epub:type="bodymatter" href="${firstChapter}">Start Reading</a></li>
</ol></nav>`,
      lang,
    ),
  );
  zip.file(
    'OEBPS/toc.ncx',
    `<?xml version="1.0" encoding="UTF-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1">
<head><meta name="dtb:uid" content="${id}"/></head>
<docTitle><text>${escapeXml(title)}</text></docTitle>
<navMap>${tocItems.map((t, i) => `<navPoint id="nav${i + 1}" playOrder="${i + 1}"><navLabel><text>${escapeXml(t.label)}</text></navLabel><content src="${t.file}"/></navPoint>`).join('')}</navMap>
</ncx>
`,
  );

  const isbn = details.ebookIsbn.trim() || details.isbn.trim();
  const meta = [
    `<dc:identifier id="bookid">${id}</dc:identifier>`,
    isbn
      ? `<dc:identifier id="isbn">urn:isbn:${escapeXml(isbn.replace(/[^0-9Xx]/g, ''))}</dc:identifier>`
      : '',
    `<dc:title id="title">${escapeXml(title)}</dc:title>`,
    details.subtitle.trim()
      ? `<dc:title id="subtitle">${escapeXml(details.subtitle.trim())}</dc:title><meta refines="#subtitle" property="title-type">subtitle</meta>`
      : '',
    author
      ? `<dc:creator id="author">${escapeXml(author)}</dc:creator><meta refines="#author" property="role" scheme="marc:relators">aut</meta>`
      : '',
    `<dc:language>${lang}</dc:language>`,
    details.publisher.trim()
      ? `<dc:publisher>${escapeXml(details.publisher.trim())}</dc:publisher>`
      : '',
    `<dc:rights>${escapeXml(data.copyright[0]!)}</dc:rights>`,
    `<dc:date>${escapeXml(details.copyrightYear.trim() || String(new Date().getFullYear()))}</dc:date>`,
    book.synopsis.trim()
      ? `<dc:description>${escapeXml(book.synopsis.trim())}</dc:description>`
      : '',
    details.seriesName.trim()
      ? `<meta property="belongs-to-collection" id="series">${escapeXml(details.seriesName.trim())}</meta><meta refines="#series" property="collection-type">series</meta>${details.seriesNumber.trim() ? `<meta refines="#series" property="group-position">${escapeXml(details.seriesNumber.trim())}</meta>` : ''}`
      : '',
    manifestExtra.length ? '<meta name="cover" content="cover-image"/>' : '',
    `<meta property="dcterms:modified">${modified}</meta>`,
  ].filter(Boolean);

  const allPages = [...pages, ...back];
  const spine = [
    // The cover is the first page a reader opens to.
    ...pages.map((p) => `<itemref idref="${p.id}"/>`),
    ...(data.contents ? ['<itemref idref="nav"/>'] : []),
    ...files.map((f) => `<itemref idref="${f.id}"/>`),
    ...back.map((p) => `<itemref idref="${p.id}"/>`),
  ];

  zip.file(
    'OEBPS/content.opf',
    `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid" xml:lang="${lang}">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
${meta.join('\n')}
</metadata>
<manifest>
<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
<item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>
<item id="css" href="style.css" media-type="text/css"/>
${manifestExtra.join('\n')}
${allPages.map((p) => `<item id="${p.id}" href="${p.file}" media-type="application/xhtml+xml"/>`).join('\n')}
${files.map((f) => `<item id="${f.id}" href="${f.file}" media-type="application/xhtml+xml"/>`).join('\n')}
</manifest>
<spine toc="ncx">
${spine.join('\n')}
</spine>
<guide>
${pages.some((p) => p.id === 'cover') ? '<reference type="cover" title="Cover" href="cover.xhtml"/>' : ''}
<reference type="toc" title="Contents" href="nav.xhtml"/>
</guide>
</package>
`,
  );
  return zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    mimeType: 'application/epub+zip',
  });
}
