import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import JSZip from 'jszip';
import { imageSize } from './imageSize.js';

const IMAGE_TYPES: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
};
import { isParagraphVariant } from '../shared/book.js';
import type { WorldHandle } from '../world/world.js';
import {
  assembleBook,
  lines,
  paragraphs,
  roundedWordCount,
  type AssembledBook,
  type BookExportOptions,
} from './book.js';

/**
 * Word (.docx) export, written as Office Open XML directly. Two layouts:
 * - `manuscript`: Standard Manuscript Format, what agents, editors and contests ask for:
 *   a title page with contact details and word count, 12 pt Times New Roman (or Courier),
 *   double-spaced, half-inch indents, "Surname / TITLE / page" in the header, each chapter on
 *   a new page a third of the way down, "#" for scene breaks.
 * - `book`: typeset like the printed book: trim size, mirrored margins, title, copyright,
 *   dedication, epigraph and contents pages, each chapter its own section opening without a
 *   running head, author and title on facing pages, page numbers from chapter one.
 */

export type DocxLayout = 'manuscript' | 'book';

export const DOCX_PAGE_SIZES = {
  '5x8': { label: '5 × 8 in', w: 7200, h: 11520 },
  '5.5x8.5': { label: '5.5 × 8.5 in', w: 7920, h: 12240 },
  '6x9': { label: '6 × 9 in', w: 8640, h: 12960 },
  a5: { label: 'A5', w: 8391, h: 11906 },
  letter: { label: 'US Letter', w: 12240, h: 15840 },
  a4: { label: 'A4', w: 11906, h: 16838 },
} as const;
export type DocxPageSize = keyof typeof DOCX_PAGE_SIZES;

export const DOCX_BOOK_FONTS = [
  'Garamond',
  'Georgia',
  'Palatino Linotype',
  'Times New Roman',
] as const;

export interface DocxOptions extends BookExportOptions {
  layout?: DocxLayout;
  /** Book layout: trim size. Manuscript layout: letter or a4 only. */
  pageSize?: DocxPageSize;
  /** Book layout typeface. */
  bookFont?: string;
  /** Manuscript layout typeface. */
  manuscriptFont?: 'Times New Roman' | 'Courier New';
  /** Book layout: set the first words of each chapter in small caps. */
  smallCapsOpening?: boolean;
  /** Book layout: start chapters on a right-hand page. */
  rectoChapters?: boolean;
}

// XML helpers

// eslint-disable-next-line no-control-regex
const INVALID_XML = /[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿]/g;
const esc = (s: string) =>
  s
    .replace(INVALID_XML, '')
    .replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

const NS =
  'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';

interface Run {
  text?: string;
  br?: boolean;
  b?: boolean;
  i?: boolean;
  u?: boolean;
  s?: boolean;
  caps?: boolean;
  field?: string;
}

function runXml(r: Run): string {
  const props = [
    r.b && '<w:b/>',
    r.i && '<w:i/>',
    r.caps && '<w:smallCaps/>',
    r.s && '<w:strike/>',
    r.u && '<w:u w:val="single"/>',
  ]
    .filter(Boolean)
    .join('');
  const rPr = props ? `<w:rPr>${props}</w:rPr>` : '';
  if (r.field)
    return `<w:r>${rPr}<w:fldChar w:fldCharType="begin"/></w:r><w:r>${rPr}<w:instrText xml:space="preserve"> ${r.field} </w:instrText></w:r><w:r>${rPr}<w:fldChar w:fldCharType="separate"/></w:r><w:r>${rPr}<w:t>1</w:t></w:r><w:r>${rPr}<w:fldChar w:fldCharType="end"/></w:r>`;
  if (r.br) return `<w:r>${rPr}<w:br/></w:r>`;
  // Tabs inside text become real tabs.
  return (r.text ?? '')
    .split('\t')
    .map(
      (t, i) =>
        `${i ? `<w:r>${rPr}<w:tab/></w:r>` : ''}${t ? `<w:r>${rPr}<w:t xml:space="preserve">${esc(t)}</w:t></w:r>` : ''}`,
    )
    .join('');
}

interface ParaOpts {
  jc?: 'left' | 'center' | 'right' | 'both';
  pageBreakBefore?: boolean;
  before?: number;
  after?: number;
  keepNext?: boolean;
  sectPr?: string;
}

function para(style: string, runs: Run[] | string, o: ParaOpts = {}): string {
  const list = typeof runs === 'string' ? textRuns(runs) : runs;
  const pPr = [
    `<w:pStyle w:val="${style}"/>`,
    o.keepNext && '<w:keepNext/>',
    o.pageBreakBefore && '<w:pageBreakBefore/>',
    (o.before !== undefined || o.after !== undefined) &&
      `<w:spacing${o.before !== undefined ? ` w:before="${o.before}"` : ''}${o.after !== undefined ? ` w:after="${o.after}"` : ''}/>`,
    o.jc && `<w:jc w:val="${o.jc}"/>`,
    o.sectPr,
  ]
    .filter(Boolean)
    .join('');
  return `<w:p><w:pPr>${pPr}</w:pPr>${list.map(runXml).join('')}</w:p>`;
}

/** Plain text with newlines kept as line breaks. */
function textRuns(s: string, base: Omit<Run, 'text' | 'br'> = {}): Run[] {
  return s
    .split('\n')
    .flatMap((line, i) => [...(i ? [{ br: true }] : []), { ...base, text: line }]);
}

// TipTap JSON → paragraphs

interface PMNode {
  type?: string;
  text?: string;
  attrs?: Record<string, unknown>;
  marks?: { type: string }[];
  content?: PMNode[];
}

function inlineRuns(nodes: PMNode[] | undefined, base: Omit<Run, 'text'> = {}): Run[] {
  const out: Run[] = [];
  for (const n of nodes ?? []) {
    if (n.type === 'text') {
      const marks = new Set((n.marks ?? []).map((m) => m.type));
      out.push({
        ...base,
        text: n.text ?? '',
        b: base.b || marks.has('bold'),
        i: base.i || marks.has('italic'),
        u: base.u || marks.has('underline'),
        s: base.s || marks.has('strike'),
      });
    } else if (n.type === 'hardBreak') out.push({ br: true });
    else if (n.type === 'entityLink') out.push({ ...base, text: String(n.attrs?.label ?? '') });
    else out.push(...inlineRuns(n.content, base));
  }
  return out;
}

/** Small caps on the first `words` words of a paragraph, splitting a run where needed. */
function smallCapsLead(runs: Run[], words = 4): Run[] {
  const out: Run[] = [];
  let seen = 0;
  let inWord = false;
  for (const r of runs) {
    if (seen >= words || r.br || r.field || !r.text) {
      out.push(r);
      continue;
    }
    let cut = r.text.length;
    for (let i = 0; i < r.text.length; i++) {
      const space = /\s/.test(r.text[i]!);
      if (!space && !inWord) inWord = true;
      if (space && inWord) {
        inWord = false;
        if (++seen >= words) {
          cut = i;
          break;
        }
      }
    }
    out.push({ ...r, text: r.text.slice(0, cut), caps: true });
    if (cut < r.text.length) out.push({ ...r, text: r.text.slice(cut) });
  }
  return out;
}

interface Ctx {
  layout: DocxLayout;
  /** True when the next body paragraph opens a chapter or follows a break. */
  fresh: boolean;
  /** True only for the chapter's very first paragraph (for the small-caps opening). */
  opening: boolean;
  smallCaps: boolean;
  sceneBreak: string;
}

const VARIANT_STYLE: Record<string, string> = {
  'no-indent': 'BodyFirst',
  opening: 'BodyFirst',
  epigraph: 'Epigraph',
  letter: 'Letter',
  verse: 'Verse',
  attribution: 'Attribution',
};

function jcOf(n: PMNode): ParaOpts['jc'] {
  const a = n.attrs?.textAlign;
  return a === 'center' ? 'center' : a === 'right' ? 'right' : a === 'justify' ? 'both' : undefined;
}

function blockXml(n: PMNode, ctx: Ctx, quote = false): string[] {
  switch (n.type) {
    case 'paragraph': {
      let runs = inlineRuns(n.content);
      const variant = isParagraphVariant(n.attrs?.variant) ? n.attrs.variant : null;
      let style = quote ? 'Quote' : ctx.fresh ? 'BodyFirst' : 'Body';
      if (variant) style = VARIANT_STYLE[variant]!;
      if (
        ctx.layout === 'book' &&
        ((ctx.opening && ctx.smallCaps && !quote && !variant) || variant === 'opening')
      )
        runs = smallCapsLead(runs);
      // An epigraph, letter or verse sits outside the run of prose: the next prose paragraph
      // still opens the chapter (or follows the break) as if it came first.
      const aside = variant && variant !== 'no-indent' && variant !== 'opening';
      if (!aside) {
        ctx.fresh = false;
        ctx.opening = false;
      }
      return [para(style, runs, { jc: jcOf(n) })];
    }
    case 'heading': {
      const level = Math.min(3, Math.max(1, Number(n.attrs?.level ?? 1)));
      ctx.fresh = true;
      return [para(`Heading${level + 1}`, inlineRuns(n.content), { jc: jcOf(n), keepNext: true })];
    }
    case 'blockquote':
      return (n.content ?? []).flatMap((c) => blockXml(c, ctx, true));
    case 'bulletList':
    case 'orderedList':
      return (n.content ?? []).flatMap((item, i) => {
        const marker = n.type === 'orderedList' ? `${i + 1}.\t` : '•\t';
        const [first, ...rest] = item.content ?? [];
        const head = first ? inlineRuns(first.content) : [];
        ctx.fresh = false;
        return [
          para('ListParagraph', [{ text: marker }, ...head]),
          ...rest.flatMap((c) => blockXml(c, ctx)),
        ];
      });
    case 'horizontalRule':
      ctx.fresh = true;
      return [para('SceneBreak', ctx.sceneBreak)];
    default:
      if (n.content) return n.content.flatMap((c) => blockXml(c, ctx, quote));
      return n.text ? [para(ctx.fresh ? 'BodyFirst' : 'Body', n.text)] : [];
  }
}

function chapterBody(scenes: unknown[], ctx: Ctx): string[] {
  ctx.fresh = true;
  ctx.opening = true;
  return scenes.flatMap((doc, i) => {
    const d = doc as PMNode;
    const blocks = d.type === 'doc' ? (d.content ?? []) : [d];
    const out: string[] = [];
    if (i > 0) {
      out.push(para('SceneBreak', ctx.sceneBreak));
      ctx.fresh = true;
    }
    for (const b of blocks) out.push(...blockXml(b, ctx));
    return out;
  });
}

// Package parts

interface Part {
  name: string;
  rId: string;
  kind: 'header' | 'footer';
  xml: string;
}

interface Media {
  name: string;
  rId: string;
  ext: string;
  data: Buffer;
}

class Parts {
  readonly list: Part[] = [];
  readonly media: Media[] = [];
  addImage(data: Buffer, ext: string) {
    const m: Media = {
      name: `image${this.media.length + 1}.${ext}`,
      rId: `rId${300 + this.media.length}`,
      ext,
      data,
    };
    this.media.push(m);
    return m.rId;
  }
  add(kind: Part['kind'], body: string) {
    const n = this.list.filter((p) => p.kind === kind).length + 1;
    const part: Part = {
      kind,
      name: `${kind}${n}.xml`,
      rId: `rId${100 + this.list.length}`,
      xml: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:${kind === 'header' ? 'hdr' : 'ftr'} ${NS}>${body}</w:${kind === 'header' ? 'hdr' : 'ftr'}>`,
    };
    this.list.push(part);
    return part.rId;
  }
}

interface SectOpts {
  w: number;
  h: number;
  margins: {
    top: number;
    bottom: number;
    left: number;
    right: number;
    header: number;
    footer: number;
  };
  start?: 'nextPage' | 'oddPage';
  headers?: { default?: string; even?: string; first?: string };
  footers?: { default?: string; even?: string; first?: string };
  titlePg?: boolean;
  pageStart?: number;
}

function sectPr(o: SectOpts): string {
  const refs = (tag: 'header' | 'footer', r?: SectOpts['headers']) =>
    Object.entries(r ?? {})
      .filter(([, id]) => id)
      .map(([type, id]) => `<w:${tag}Reference w:type="${type}" r:id="${id}"/>`)
      .join('');
  const m = o.margins;
  return `<w:sectPr>${refs('header', o.headers)}${refs('footer', o.footers)}${o.start ? `<w:type w:val="${o.start}"/>` : ''}<w:pgSz w:w="${o.w}" w:h="${o.h}"/><w:pgMar w:top="${m.top}" w:right="${m.right}" w:bottom="${m.bottom}" w:left="${m.left}" w:header="${m.header}" w:footer="${m.footer}" w:gutter="0"/>${o.pageStart !== undefined ? `<w:pgNumType w:start="${o.pageStart}"/>` : ''}${o.titlePg ? '<w:titlePg/>' : ''}</w:sectPr>`;
}

/** Close a section: an empty paragraph that carries its properties. */
const endSection = (o: SectOpts) =>
  `<w:p><w:pPr><w:pStyle w:val="Normal"/>${sectPr(o)}</w:pPr></w:p>`;

// Styles

function stylesXml(layout: DocxLayout, font: string): string {
  const ms = layout === 'manuscript';
  const size = ms ? 24 : 22; // half-points
  // Manuscripts are double-spaced; books get a comfortable 1.3.
  const line = ms ? 480 : 312;
  const indent = ms ? 720 : 360;
  const bodyJc = ms ? 'left' : 'both';
  const style = (id: string, name: string, pPr: string, rPr = '', basedOn = 'Normal', extra = '') =>
    `<w:style w:type="paragraph" w:styleId="${id}"${id === 'Normal' ? ' w:default="1"' : ''}><w:name w:val="${name}"/>${id === 'Normal' ? '' : `<w:basedOn w:val="${basedOn}"/>`}${extra}<w:qFormat/><w:pPr>${pPr}</w:pPr>${rPr ? `<w:rPr>${rPr}</w:rPr>` : ''}</w:style>`;
  const sp = (before: number, after: number, l = line) =>
    `<w:spacing w:before="${before}" w:after="${after}" w:line="${l}" w:lineRule="auto"/>`;
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles ${NS}>
<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="${font}" w:hAnsi="${font}" w:eastAsia="${font}" w:cs="${font}"/><w:sz w:val="${size}"/><w:szCs w:val="${size}"/><w:lang w:val="en-US"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr>${sp(0, 0)}</w:pPr></w:pPrDefault></w:docDefaults>
${style('Normal', 'Normal', '<w:widowControl/>')}
${style('Body', 'Body Text', `<w:ind w:firstLine="${indent}"/><w:jc w:val="${bodyJc}"/>`)}
${style('BodyFirst', 'Body Text First', `<w:ind w:firstLine="0"/><w:jc w:val="${bodyJc}"/>`, '', 'Body')}
${style('Heading1', 'heading 1', `<w:keepNext/><w:spacing w:before="${ms ? 0 : 2160}" w:after="${ms ? 480 : 720}"/><w:jc w:val="center"/><w:outlineLvl w:val="0"/>`, ms ? '' : '<w:sz w:val="34"/>')}
${style('ChapterNumber', 'Chapter Number', `<w:keepNext/><w:spacing w:before="${ms ? 0 : 2160}" w:after="${ms ? 0 : 200}"/><w:jc w:val="center"/>`, ms ? '' : '<w:caps/><w:spacing w:val="40"/><w:sz w:val="19"/>')}
${style('Heading2', 'heading 2', `<w:keepNext/>${sp(360, 180)}<w:jc w:val="center"/><w:outlineLvl w:val="1"/>`, ms ? '' : '<w:i/><w:sz w:val="26"/>')}
${style('Heading3', 'heading 3', `<w:keepNext/>${sp(300, 120)}<w:outlineLvl w:val="2"/>`, ms ? '' : '<w:i/>')}
${style('Heading4', 'heading 4', `<w:keepNext/>${sp(240, 120)}<w:outlineLvl w:val="3"/>`, ms ? '' : '<w:i/>')}
${style('SceneBreak', 'Scene Break', `<w:keepNext/>${ms ? '' : sp(200, 200)}<w:ind w:firstLine="0"/><w:jc w:val="center"/>`)}
${style('Quote', 'Quote', `<w:ind w:left="${indent * 2}" w:right="${indent * 2}" w:firstLine="0"/>${sp(120, 120)}`)}
${style('Epigraph', 'Epigraph', `<w:ind w:left="${indent * 2}" w:right="${indent * 2}" w:firstLine="0"/>`, '<w:i/>')}
${style('Letter', 'Letter', `<w:ind w:left="${indent * 2}" w:right="${indent}" w:firstLine="0"/>`)}
${style('Verse', 'Verse', `<w:ind w:left="${indent * 2}" w:firstLine="0"/>`)}
${style('Attribution', 'Attribution', '<w:ind w:firstLine="0"/><w:jc w:val="right"/>')}
${style('ListParagraph', 'List Paragraph', `<w:tabs><w:tab w:val="left" w:pos="${indent * 2}"/></w:tabs><w:ind w:left="${indent * 2}" w:hanging="${indent}"/>`)}
${style('Title', 'Title', `<w:spacing w:before="${ms ? 0 : 2400}" w:after="240"/><w:jc w:val="center"/>`, ms ? '' : '<w:sz w:val="56"/>')}
${style('Subtitle', 'Subtitle', '<w:spacing w:after="240"/><w:jc w:val="center"/>', ms ? '' : '<w:i/><w:sz w:val="28"/>')}
${style('Center', 'Centered', '<w:jc w:val="center"/>')}
${style('Copyright', 'Copyright', '<w:spacing w:after="160" w:line="264" w:lineRule="auto"/>', '<w:sz w:val="17"/>')}
${style('TOC1', 'toc 1', '<w:spacing w:after="80"/>')}
${style('Header', 'header', '<w:jc w:val="center"/>', ms ? '' : '<w:smallCaps/><w:sz w:val="18"/>')}
${style('Footer', 'footer', '<w:jc w:val="center"/>', ms ? '' : '<w:sz w:val="18"/>')}
</w:styles>`;
}

// Layouts

const titleKeyword = (title: string) => {
  const words = title.trim().split(/\s+/);
  return (
    words.length <= 3 ? words : words.filter((w) => !/^(the|a|an|of|and)$/i.test(w)).slice(0, 2)
  )
    .join(' ')
    .toUpperCase();
};

function chapterHead(c: AssembledBook['chapters'][number], o: ParaOpts = {}): string[] {
  if (c.numberText && c.title)
    return [
      para('ChapterNumber', c.numberText, { ...o, keepNext: true }),
      para('Heading1', c.title, { before: 0 }),
    ];
  return [para('Heading1', c.numberText || c.title || 'Untitled', o)];
}

function manuscriptBody(data: AssembledBook, opts: DocxOptions, parts: Parts): string[] {
  const page = DOCX_PAGE_SIZES[opts.pageSize === 'a4' ? 'a4' : 'letter'];
  const margins = { top: 1440, bottom: 1440, left: 1440, right: 1440, header: 720, footer: 720 };
  const d = data.details;
  const author = data.author || d.legalName.trim();
  const surname = author.split(/\s+/).pop() ?? '';
  const header = parts.add(
    'header',
    para(
      'Normal',
      [
        { text: `${surname ? `${surname} / ` : ''}${titleKeyword(data.book.title)} / ` },
        { field: 'PAGE' },
      ],
      { jc: 'right' },
    ),
  );
  const ctx: Ctx = {
    layout: 'manuscript',
    fresh: true,
    opening: true,
    smallCaps: false,
    sceneBreak: '#',
  };

  // Title page: contact details top left, word count top right, title halfway down.
  const contact = [
    d.legalName.trim() || author,
    ...lines(d.address),
    d.phone.trim(),
    d.email.trim(),
  ].filter(Boolean);
  const wc = `about ${roundedWordCount(data.wordCount)} words`;
  const out: string[] = [];
  const tab = `<w:tabs><w:tab w:val="right" w:pos="${page.w - margins.left - margins.right}"/></w:tabs>`;
  (contact.length ? contact : ['']).forEach((line, i) => {
    out.push(
      `<w:p><w:pPr><w:pStyle w:val="Normal"/>${tab}<w:spacing w:line="240" w:lineRule="auto"/></w:pPr>${runXml({ text: i === 0 ? `${line}\t${wc}` : line })}</w:p>`,
    );
  });
  out.push(para('Title', data.book.title, { before: 3600 }));
  if (d.subtitle.trim()) out.push(para('Subtitle', d.subtitle.trim()));
  if (author) out.push(para('Center', `by ${author}`));
  out.push(endSection({ ...page, margins }));

  data.chapters.forEach((c, i) => {
    out.push(...chapterHead(c, { pageBreakBefore: i > 0, before: 2880 }));
    out.push(...chapterBody(c.scenes, ctx));
  });
  out.push(para('SceneBreak', 'THE END', { before: 480 }));
  out.push(
    sectPr({ ...page, margins, start: 'nextPage', headers: { default: header }, pageStart: 1 }),
  );
  return out;
}

/** A page that is only the cover picture, as large as the page allows. */
function coverPage(cover: Cover, page: { w: number; h: number }): string {
  // Twips to EMU; a hair smaller than the page so Word never spills onto a second page.
  const pw = page.w * 635 * 0.98;
  const ph = page.h * 635 * 0.97;
  const scale = Math.min(pw / cover.width, ph / cover.height);
  const cx = Math.round(cover.width * scale);
  const cy = Math.round(cover.height * scale);
  const none = { top: 0, bottom: 0, left: 0, right: 0, header: 0, footer: 0 };
  const A = 'http://schemas.openxmlformats.org/drawingml/2006/main';
  const PIC = 'http://schemas.openxmlformats.org/drawingml/2006/picture';
  const WP = 'http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing';
  const drawing = `<w:drawing><wp:inline xmlns:wp="${WP}" distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="1" name="Cover"/><a:graphic xmlns:a="${A}"><a:graphicData uri="${PIC}"><pic:pic xmlns:pic="${PIC}"><pic:nvPicPr><pic:cNvPr id="1" name="Cover"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${cover.rId}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing>`;
  // The section ends in the picture's own paragraph, so no empty paragraph follows it.
  return `<w:p><w:pPr><w:pStyle w:val="Normal"/><w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/><w:jc w:val="center"/>${sectPr({ ...page, margins: none })}</w:pPr><w:r>${drawing}</w:r></w:p>`;
}

interface Cover {
  rId: string;
  width: number;
  height: number;
}

function bookBody(data: AssembledBook, opts: DocxOptions, parts: Parts, cover?: Cover): string[] {
  const page = DOCX_PAGE_SIZES[opts.pageSize ?? '6x9'];
  const small = page.w <= 8640;
  const margins = {
    top: small ? 1080 : 1440,
    bottom: small ? 1080 : 1440,
    left: small ? 1260 : 1620, // inside (mirrored)
    right: small ? 900 : 1260, // outside
    header: small ? 576 : 720,
    footer: small ? 576 : 720,
  };
  const d = data.details;
  const author = data.author;
  const ctx: Ctx = {
    layout: 'book',
    fresh: true,
    opening: true,
    smallCaps: opts.smallCapsOpening ?? true,
    sceneBreak: '⁂',
  };
  const pageNumber = para('Footer', [{ field: 'PAGE' }]);
  const footers = {
    default: parts.add('footer', pageNumber),
    even: parts.add('footer', pageNumber),
    first: parts.add('footer', pageNumber),
  };
  const headers = {
    default: parts.add('header', para('Header', data.book.title)),
    even: parts.add('header', para('Header', author || data.book.title)),
    first: parts.add('header', para('Header', '')),
  };
  const body = (pageStart?: number): SectOpts => ({
    ...page,
    margins,
    start: opts.rectoChapters ? 'oddPage' : 'nextPage',
    headers,
    footers,
    titlePg: true,
    pageStart,
  });

  const out: string[] = [];
  const front: string[] = [];
  if (cover) out.push(coverPage(cover, page));

  // Title page
  front.push(para('Title', data.book.title));
  if (d.subtitle.trim()) front.push(para('Subtitle', d.subtitle.trim()));
  if (d.seriesName.trim())
    front.push(
      para(
        'Center',
        `${d.seriesNumber.trim() ? `Book ${d.seriesNumber.trim()} of ` : ''}${d.seriesName.trim()}`,
      ),
    );
  if (author) front.push(para('Center', author, { before: 1200 }));
  if (d.publisher.trim())
    front.push(para('Center', d.publisher.trim().toUpperCase(), { before: 2400 }));

  // Copyright page, set low on the page
  data.copyright.forEach((l, i) =>
    front.push(
      para('Copyright', l, i === 0 ? { pageBreakBefore: true, before: small ? 3600 : 5400 } : {}),
    ),
  );

  if (d.dedication.trim())
    paragraphs(d.dedication).forEach((p, i) =>
      front.push(
        para(
          'Center',
          textRuns(p, { i: true }),
          i === 0 ? { pageBreakBefore: true, before: 2880 } : {},
        ),
      ),
    );
  if (d.epigraph.trim()) {
    paragraphs(d.epigraph).forEach((p, i) =>
      front.push(
        para(
          'Epigraph',
          textRuns(p, { i: true }),
          i === 0 ? { pageBreakBefore: true, before: 2880 } : {},
        ),
      ),
    );
    if (d.epigraphSource.trim()) front.push(para('Attribution', `— ${d.epigraphSource.trim()}`));
  }
  if (data.contents && data.chapters.length > 1) {
    front.push(para('Heading2', 'Contents', { pageBreakBefore: true, before: 1440 }));
    for (const c of data.chapters) front.push(para('TOC1', c.tocLabel));
  }
  out.push(...front, endSection({ ...page, margins }));

  data.chapters.forEach((c, i) => {
    out.push(...chapterHead(c));
    out.push(...chapterBody(c.scenes, ctx));
    out.push(endSection(body(i === 0 ? 1 : undefined)));
  });

  const backPage = (heading: string, paras: string[], style = 'Body') => {
    out.push(para('Heading1', heading));
    paras.forEach((p, i) => out.push(para(i === 0 ? 'BodyFirst' : style, p)));
    out.push(endSection(body()));
  };
  if (d.acknowledgments.trim()) backPage('Acknowledgments', paragraphs(d.acknowledgments));
  if (d.aboutAuthor.trim()) backPage('About the Author', paragraphs(d.aboutAuthor));
  if (d.alsoBy.trim()) {
    out.push(para('Heading1', `Also by ${author || 'the Author'}`));
    for (const l of lines(d.alsoBy)) out.push(para('Center', textRuns(l, { i: true })));
    out.push(endSection(body()));
  }
  // The last section's properties close the body.
  const last = out.pop()!;
  const props = last.match(/<w:sectPr>.*<\/w:sectPr>/)![0];
  out.push(props);
  return out;
}

/** Build a .docx file for one book. */
export async function buildDocx(
  world: WorldHandle,
  bookId: string,
  opts: DocxOptions = {},
): Promise<Buffer> {
  const layout = opts.layout ?? 'manuscript';
  const data = assembleBook(world, bookId, {
    ...opts,
    numberStyle: opts.numberStyle ?? 'words',
  });
  if (!data) throw new Error('Book not found');
  const parts = new Parts();
  const font =
    layout === 'manuscript'
      ? (opts.manuscriptFont ?? 'Times New Roman')
      : DOCX_BOOK_FONTS.includes(opts.bookFont as (typeof DOCX_BOOK_FONTS)[number])
        ? opts.bookFont!
        : 'Garamond';
  // Book layout opens on the cover, as the printed book does. Manuscripts never carry one.
  let cover: Cover | undefined;
  const coverName = data.details.cover;
  if (layout === 'book' && opts.cover !== false && coverName) {
    const file = join(world.assetsDir, coverName);
    const ext = coverName.split('.').pop()!.toLowerCase();
    if (existsSync(file) && IMAGE_TYPES[ext]) {
      const bytes = readFileSync(file);
      const size = imageSize(bytes);
      if (size) cover = { rId: parts.addImage(bytes, ext), ...size };
    }
  }
  const body =
    layout === 'manuscript'
      ? manuscriptBody(data, opts, parts)
      : bookBody(data, opts, parts, cover);

  const zip = new JSZip();
  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
${[...new Set(parts.media.map((m) => m.ext))].map((ext) => `<Default Extension="${ext}" ContentType="${IMAGE_TYPES[ext]}"/>`).join('\n')}
<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
<Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/>
${parts.list.map((p) => `<Override PartName="/word/${p.name}" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.${p.kind}+xml"/>`).join('\n')}
<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>
</Types>`,
  );
  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>
</Relationships>`,
  );
  zip.file(
    'word/_rels/document.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/>
${parts.list.map((p) => `<Relationship Id="${p.rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${p.kind}" Target="${p.name}"/>`).join('\n')}
${parts.media.map((m) => `<Relationship Id="${m.rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${m.name}"/>`).join('\n')}
</Relationships>`,
  );
  zip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:document ${NS}><w:body>${body.join('\n')}</w:body></w:document>`,
  );
  zip.file('word/styles.xml', stylesXml(layout, font));
  zip.file(
    'word/settings.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:settings ${NS}>${layout === 'book' ? '<w:mirrorMargins/><w:evenAndOddHeaders/>' : ''}<w:defaultTabStop w:val="720"/><w:characterSpacingControl w:val="doNotCompress"/><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>`,
  );
  for (const p of parts.list) zip.file(`word/${p.name}`, p.xml);
  for (const m of parts.media) zip.file(`word/media/${m.name}`, m.data);
  const created = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
  zip.file(
    'docProps/core.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
<dc:title>${esc(data.book.title)}</dc:title>
<dc:creator>${esc(data.author)}</dc:creator>
<dcterms:created xsi:type="dcterms:W3CDTF">${created}</dcterms:created>
<dcterms:modified xsi:type="dcterms:W3CDTF">${created}</dcterms:modified>
</cp:coreProperties>`,
  );
  zip.file(
    'docProps/app.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Mundus Scriptus</Application><Words>${data.wordCount}</Words></Properties>`,
  );
  return zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
}
