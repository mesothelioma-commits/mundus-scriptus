import { describe, expect, it } from 'vitest';
import { docToHtml, isEmptyDoc } from './docToHtml.js';

const p = (...content: object[]) => ({ type: 'paragraph', content });
const t = (text: string, marks: string[] = []) => ({
  type: 'text',
  text,
  marks: marks.map((type) => ({ type })),
});

describe('docToHtml', () => {
  it('converts paragraphs, marks and escapes text', () => {
    const doc = {
      type: 'doc',
      content: [p(t('Fish & '), t('chips', ['bold', 'italic']), t(' <now>'))],
    };
    expect(docToHtml(doc)).toBe('<p>Fish &amp; <em><strong>chips</strong></em> &lt;now&gt;</p>');
  });

  it('renders codex links as their text and scene breaks as an asterism', () => {
    const doc = {
      type: 'doc',
      content: [
        p({ type: 'entityLink', attrs: { id: 'x', label: 'Ysolde' } }, t(' rode.')),
        { type: 'horizontalRule' },
      ],
    };
    expect(docToHtml(doc)).toBe(
      '<p>Ysolde rode.</p>\n<p class="scene-break" role="separator">⁂</p>',
    );
  });

  it('shifts headings below the chapter title and keeps alignment', () => {
    const doc = {
      type: 'doc',
      content: [
        { type: 'heading', attrs: { level: 1, textAlign: 'center' }, content: [t('Part one')] },
      ],
    };
    expect(docToHtml(doc)).toBe('<h2 class="align-center">Part one</h2>');
  });

  it('handles lists, quotes, hard breaks and empty paragraphs', () => {
    const doc = {
      type: 'doc',
      content: [
        { type: 'blockquote', content: [p(t('a'), { type: 'hardBreak' }, t('b'))] },
        { type: 'bulletList', content: [{ type: 'listItem', content: [p(t('item'))] }] },
        { type: 'paragraph' },
      ],
    };
    expect(docToHtml(doc)).toBe(
      '<blockquote><p>a<br/>b</p></blockquote>\n<ul><li><p>item</p></li></ul>\n<p><br/></p>',
    );
  });

  it('keeps the text of unknown nodes and survives bad input', () => {
    expect(
      docToHtml({ type: 'doc', content: [{ type: 'mystery', content: [p(t('kept'))] }] }),
    ).toBe('<p>kept</p>');
    expect(docToHtml(null)).toBe('');
    expect(docToHtml('nope')).toBe('');
  });

  it('detects empty documents', () => {
    expect(isEmptyDoc({ type: 'doc', content: [{ type: 'paragraph' }] })).toBe(true);
    expect(isEmptyDoc({ type: 'doc', content: [p(t('  '))] })).toBe(true);
    expect(isEmptyDoc({ type: 'doc', content: [p(t('Hi'))] })).toBe(false);
  });
});
