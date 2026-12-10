import { Fragment, useEffect, useState, type ReactNode } from 'react';
import type { BookDetails } from '@wb/core/shared';
import { assetUrl, desktop, get } from '@/lib/api';

export const PAGE_SIZES: Record<string, { label: string; size: string }> = {
  '5x8': { label: '5 × 8 in (mass market)', size: '5in 8in' },
  '5.5x8.5': { label: '5.5 × 8.5 in (digest)', size: '5.5in 8.5in' },
  '6x9': { label: '6 × 9 in (trade paperback)', size: '6in 9in' },
  a5: { label: 'A5', size: 'A5' },
  a4: { label: 'A4', size: 'A4' },
  letter: { label: 'US Letter', size: 'letter' },
};

interface PrintData {
  css: string;
  title: string;
  author: string;
  details: BookDetails;
  copyright: string[];
  contents: boolean;
  chapters: { numberText: string; title: string; tocLabel: string; html: string }[];
}

/** A CSS string literal, for running heads. */
const cssString = (s: string) => `"${s.replace(/["\\]/g, '\\$&').replace(/\n/g, ' ')}"`;

/** Free text as paragraphs; blank lines split them, single newlines are line breaks. */
function Paras({ text, className }: { text: string; className?: string }) {
  return (
    <>
      {text
        .split(/\n\s*\n/)
        .map((p) => p.trim())
        .filter(Boolean)
        .map((p, i) => (
          <p key={i} className={className}>
            {p.split('\n').map((line, j) => (
              <Fragment key={j}>
                {j > 0 && <br />}
                {line}
              </Fragment>
            ))}
          </p>
        ))}
    </>
  );
}

/**
 * The book typeset for print. Electron opens this page in a hidden window and saves it as a
 * PDF; in a browser it can be printed directly. Always black on white, whatever the theme.
 * The typesetting (chapter heads, indents, scene breaks) is the EPUB's, sent by the server.
 */
export function PrintPage() {
  const params = new URLSearchParams(window.location.search);
  const bookId = params.get('book') ?? '';
  const size = PAGE_SIZES[params.get('size') ?? '6x9'] ?? PAGE_SIZES['6x9']!;
  const margin = Math.min(40, Math.max(8, Number(params.get('margin')) || 18));
  const fontPt = Math.min(16, Math.max(8, Number(params.get('font')) || 11));
  const pageNumbers = params.get('pages') !== 'off' && params.get('numbers') !== 'off';
  const heads = params.get('heads') !== 'off';
  const recto = params.get('recto') === 'on';
  const withCover = params.get('cover') !== 'off';
  const browserPrint = params.get('browserPrint') === 'on';
  const opening = ['small-caps', 'drop-cap', 'plain'].includes(params.get('opening') ?? '')
    ? params.get('opening')!
    : 'small-caps';
  const [data, setData] = useState<PrintData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const q = new URLSearchParams();
    for (const k of ['numbers', 'contents', 'version', 'mix']) {
      const v = params.get(k);
      // `numbers` once meant page numbers (on/off); only pass chapter-number styles through.
      if (v && !(k === 'numbers' && (v === 'on' || v === 'off'))) q.set(k, v);
    }
    get<PrintData>(`/export/books/${encodeURIComponent(bookId)}/print?${q.toString()}`)
      .then(setData)
      .catch((e: Error) => setError(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookId]);

  // Tell the desktop app once text and fonts are laid out.
  useEffect(() => {
    if (!data && !error) return;
    let cancelled = false;
    // Wait for fonts and the cover picture, so the PDF never captures a half-loaded page.
    const images = Array.from(document.images).map((img) => img.decode().catch(() => undefined));
    void Promise.all([document.fonts.ready, ...images]).then(() => {
      requestAnimationFrame(() => {
        if (cancelled) return;
        if (desktop) desktop.printReady();
        // In a browser (another device), open its print dialog, where "Save as PDF" is.
        else if (data && browserPrint) window.print();
      });
    });
    return () => {
      cancelled = true;
    };
  }, [data, error, browserPrint]);

  if (error) return <p style={{ padding: '2rem' }}>{error}</p>;
  if (!data) return null;
  const d = data.details;
  const inside = margin + 4;

  const css = `
    ${data.css}
    @page {
      size: ${size.size};
      margin: ${margin}mm ${margin}mm ${margin + 4}mm ${inside}mm;
      ${pageNumbers ? '@bottom-center { content: counter(page); font-family: var(--wb-font-manuscript); font-size: 9pt; }' : ''}
    }
    @page :left {
      margin-left: ${margin}mm; margin-right: ${inside}mm;
      ${heads ? `@top-center { content: ${cssString(data.author || data.title)}; font-family: var(--wb-font-manuscript); font-size: 8.5pt; font-variant: small-caps; letter-spacing: 0.08em; }` : ''}
    }
    @page :right {
      ${heads ? `@top-center { content: ${cssString(data.title)}; font-family: var(--wb-font-manuscript); font-size: 8.5pt; font-variant: small-caps; letter-spacing: 0.08em; }` : ''}
    }
    /* Front matter and blank pages carry no running heads or numbers. */
    @page cover { margin: 0; @top-center { content: none; } @bottom-center { content: none; } }
    .print-book .cover-page { page: cover; break-after: page; height: 100vh; display: flex; align-items: center; justify-content: center; margin: 0; }
    .print-book .cover-page img { max-width: 100%; max-height: 100vh; object-fit: contain; }
    @page front { @top-center { content: none; } @bottom-center { content: none; } }
    @page :blank { @top-center { content: none; } @bottom-center { content: none; } }
    html, body, #root { background: #fff !important; color: #000 !important; height: auto; }
    body { margin: 0; }
    .print-book { font-family: var(--wb-font-manuscript); font-size: ${fontPt}pt; line-height: 1.45; color: #000; }
    .print-book .front { page: front; }
    .print-book .front > section { break-after: page; }
    .print-book .title-page { padding-top: 22%; margin-top: 0; }
    .print-book .title-page h1.book-title { font-family: var(--wb-font-heading); }
    .print-book .copyright-page { padding-top: 45%; margin-top: 0; }
    .print-book .dedication, .print-book .epigraph-page { padding-top: 30%; margin-top: 0; }
    .print-book .toc h1 { margin-top: 15%; font-family: var(--wb-font-heading); }
    .print-book .chapter, .print-book .back, .print-book .also-by { break-before: ${recto ? 'right' : 'page'}; }
    .print-book .chapter-head { margin: 22% 0 2.5em; }
    .print-book h1.chapter-title { font-family: var(--wb-font-heading); }
    .print-book .scene-break { break-after: avoid; }
    .print-book .back h1, .print-book .also-by h1 { margin-top: 22%; font-family: var(--wb-font-heading); }
  `;

  const front: ReactNode[] = [
    <section key="title" className="title-page">
      <h1 className="book-title">{data.title}</h1>
      {d.subtitle.trim() && <p className="subtitle">{d.subtitle}</p>}
      {d.seriesName.trim() && (
        <p className="series">
          {d.seriesNumber.trim() ? `Book ${d.seriesNumber.trim()} of ` : ''}
          {d.seriesName}
        </p>
      )}
      {data.author && <p className="author">{data.author}</p>}
      {d.publisher.trim() && <p className="publisher">{d.publisher}</p>}
    </section>,
    <section key="copyright" className="copyright-page">
      {data.copyright.map((l, i) => (
        <p key={i}>{l}</p>
      ))}
    </section>,
  ];
  if (d.dedication.trim())
    front.push(
      <section key="dedication" className="dedication">
        <Paras text={d.dedication} />
      </section>,
    );
  if (d.epigraph.trim())
    front.push(
      <section key="epigraph" className="epigraph-page">
        <Paras text={d.epigraph} />
        {d.epigraphSource.trim() && <p className="epigraph-source">— {d.epigraphSource}</p>}
      </section>,
    );
  if (data.contents && data.chapters.length > 1)
    front.push(
      <section key="toc" className="toc">
        <h1>Contents</h1>
        <ol>
          {data.chapters.map((c, i) => (
            <li key={i}>{c.tocLabel}</li>
          ))}
          {d.acknowledgments.trim() && <li>Acknowledgments</li>}
          {d.aboutAuthor.trim() && <li>About the Author</li>}
        </ol>
      </section>,
    );

  return (
    <div className={`print-book opening-${opening}`} lang="en">
      <style>{css}</style>
      {withCover && d.cover && (
        <section className="cover-page">
          <img src={assetUrl(d.cover) ?? ''} alt={`Cover of ${data.title}`} />
        </section>
      )}
      <div className="front">{front}</div>
      {data.chapters.map((c, i) => (
        <section key={i} className="chapter">
          <header className="chapter-head">
            {c.numberText && c.title ? (
              <>
                <p className="chapter-number">{c.numberText}</p>
                <h1 className="chapter-title">{c.title}</h1>
              </>
            ) : (
              <h1 className="chapter-title">{c.numberText || c.title || 'Untitled'}</h1>
            )}
          </header>
          {/* Generated by our own converter from the manuscript, with all text escaped. */}
          <div className="chapter-body" dangerouslySetInnerHTML={{ __html: c.html }} />
        </section>
      ))}
      {d.acknowledgments.trim() && (
        <section className="back">
          <h1>Acknowledgments</h1>
          <Paras text={d.acknowledgments} />
        </section>
      )}
      {d.aboutAuthor.trim() && (
        <section className="back">
          <h1>About the Author</h1>
          <Paras text={d.aboutAuthor} />
        </section>
      )}
      {d.alsoBy.trim() && (
        <section className="also-by">
          <h1>Also by {data.author || 'the Author'}</h1>
          {d.alsoBy
            .split('\n')
            .map((l) => l.trim())
            .filter(Boolean)
            .map((l, i) => (
              <p key={i}>{l}</p>
            ))}
        </section>
      )}
    </div>
  );
}
