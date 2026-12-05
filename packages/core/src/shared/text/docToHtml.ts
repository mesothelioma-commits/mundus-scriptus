/**
 * Convert a TipTap/ProseMirror document (JSON) to clean XHTML for EPUB and print. Only the
 * node and mark types the manuscript editor produces are handled; anything else degrades
 * to its text so nothing a writer typed is ever lost.
 */

interface PMNode {
  type?: string;
  text?: string;
  attrs?: Record<string, unknown>;
  marks?: { type: string }[];
  content?: PMNode[];
}

export function escapeXml(s: string): string {
  return s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );
}

const MARK_TAG: Record<string, string> = {
  bold: 'strong',
  italic: 'em',
  underline: 'u',
  strike: 's',
};
const ALIGN = new Set(['center', 'right', 'justify']);

const VARIANTS = new Set(['no-indent', 'opening', 'epigraph', 'letter', 'verse', 'attribution']);

/** Classes for alignment and paragraph style: `align-center`, `v-epigraph`. */
function classAttr(node: PMNode): string {
  const classes: string[] = [];
  const a = node.attrs?.textAlign;
  if (typeof a === 'string' && ALIGN.has(a)) classes.push(`align-${a}`);
  const v = node.attrs?.variant;
  if (typeof v === 'string' && VARIANTS.has(v)) classes.push(`v-${v}`);
  return classes.length ? ` class="${classes.join(' ')}"` : '';
}

function inline(nodes: PMNode[] | undefined): string {
  if (!nodes) return '';
  return nodes
    .map((n) => {
      if (n.type === 'text') {
        let html = escapeXml(n.text ?? '');
        for (const m of n.marks ?? []) {
          const tag = MARK_TAG[m.type];
          if (tag) html = `<${tag}>${html}</${tag}>`;
        }
        return html;
      }
      if (n.type === 'hardBreak') return '<br/>';
      // A codex link reads as the text the writer chose.
      if (n.type === 'entityLink') return escapeXml(String(n.attrs?.label ?? ''));
      return inline(n.content) || escapeXml(n.text ?? '');
    })
    .join('');
}

function block(n: PMNode): string {
  switch (n.type) {
    case 'paragraph':
      return `<p${classAttr(n)}>${inline(n.content) || '<br/>'}</p>`;
    case 'heading': {
      // Inside a chapter, the chapter title is h1; manuscript headings start at h2.
      const level = Math.min(6, Math.max(2, Number(n.attrs?.level ?? 1) + 1));
      return `<h${level}${classAttr(n)}>${inline(n.content)}</h${level}>`;
    }
    case 'blockquote':
      return `<blockquote>${blocks(n.content)}</blockquote>`;
    case 'bulletList':
      return `<ul>${blocks(n.content)}</ul>`;
    case 'orderedList':
      return `<ol>${blocks(n.content)}</ol>`;
    case 'listItem':
      return `<li>${blocks(n.content)}</li>`;
    case 'horizontalRule':
      return '<p class="scene-break" role="separator">⁂</p>';
    default:
      return n.content ? blocks(n.content) : n.text ? `<p>${escapeXml(n.text)}</p>` : '';
  }
}

function blocks(nodes: PMNode[] | undefined): string {
  return (nodes ?? []).map(block).join('\n');
}

/** HTML for one scene's document. Empty or missing documents produce an empty string. */
export function docToHtml(doc: unknown): string {
  if (!doc || typeof doc !== 'object') return '';
  const d = doc as PMNode;
  return d.type === 'doc' ? blocks(d.content) : block(d);
}

/** True if the document has no visible text. */
export function isEmptyDoc(doc: unknown): boolean {
  let found = false;
  const walk = (n: PMNode) => {
    if (found) return;
    if ((n.type === 'text' && n.text?.trim()) || n.type === 'entityLink') found = true;
    n.content?.forEach(walk);
  };
  if (doc && typeof doc === 'object') walk(doc as PMNode);
  return !found;
}
