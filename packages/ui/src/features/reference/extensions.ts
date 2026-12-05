import { Extension, mergeAttributes, type Range } from '@tiptap/core';
import Mention from '@tiptap/extension-mention';
import type { Node as PMNode } from '@tiptap/pm/model';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import type { SuggestionOptions } from '@tiptap/suggestion';
import { underlines, type NameMatcher, type WorldHighlights } from '@wb/core/shared';

/** What the editor extensions need from the app, read fresh on every use. */
export interface EntityContext {
  matcher: NameMatcher;
  detect: boolean;
  highlights: WorldHighlights;
  /** Entry type by entry id. */
  types: Map<string, string>;
}

/** The writer's color for an entry's type, as a style the underline and link CSS read. */
function colorStyle(ctx: EntityContext, entryId: string): { style?: string } {
  const type = ctx.types.get(entryId);
  const color = type ? ctx.highlights.types[type]?.color : undefined;
  return color ? { style: `--entity-color: ${color}` } : {};
}

export type MentionItem =
  | { kind: 'entry'; id: string; label: string; type: string; summary: string }
  | { kind: 'create'; label: string };

/**
 * A link to a codex entry inside the manuscript. Shows the text the writer chose (which can
 * differ from the entry's name, like "Ysolde" for "Ysolde Varr") and remembers the entry.
 */
export function entityLink(suggestion: Omit<SuggestionOptions<MentionItem>, 'editor'>) {
  return Mention.extend({
    name: 'entityLink',
    addAttributes() {
      return {
        id: {
          default: null,
          parseHTML: (el) => el.getAttribute('data-entity-id'),
          renderHTML: (a) => ({ 'data-entity-id': a.id }),
        },
        label: { default: null, parseHTML: (el) => el.textContent, renderHTML: () => ({}) },
      };
    },
    parseHTML() {
      return [{ tag: 'span[data-entity-id]' }];
    },
    renderHTML({ node, HTMLAttributes }) {
      return [
        'span',
        mergeAttributes({ class: 'entity-mention' }, HTMLAttributes),
        node.attrs.label ?? '',
      ];
    },
    renderText({ node }) {
      return node.attrs.label ?? '';
    },
  }).configure({ suggestion: suggestion as SuggestionOptions });
}

export const nameKey = new PluginKey<DecorationSet>('nameDetection');

/** Text of each textblock with document positions for every character; atoms become U+FFFC. */
export function textblocks(doc: PMNode) {
  const blocks: { text: string; positions: number[] }[] = [];
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true;
    let text = '';
    const positions: number[] = [];
    node.forEach((child, offset) => {
      if (child.isText) {
        for (let i = 0; i < child.text!.length; i++) positions.push(pos + 1 + offset + i);
        text += child.text;
      } else {
        positions.push(pos + 1 + offset);
        text += '￼';
      }
    });
    blocks.push({ text, positions });
    return false;
  });
  return blocks;
}

function detect(doc: PMNode, ctx: EntityContext): DecorationSet {
  const decos: Decoration[] = [];
  // Links take their type's color too.
  if (Object.keys(ctx.highlights.types).length > 0) {
    doc.descendants((node, pos) => {
      if (node.type.name !== 'entityLink' || !node.attrs.id) return;
      const style = colorStyle(ctx, node.attrs.id as string);
      if (style.style) decos.push(Decoration.node(pos, pos + node.nodeSize, style));
    });
  }
  if (ctx.detect && ctx.matcher.size > 0) {
    for (const { text, positions } of textblocks(doc)) {
      for (const m of ctx.matcher.find(text)) {
        if (!underlines(ctx.highlights, m.entryId, ctx.types.get(m.entryId))) continue;
        const from = positions[m.start]!;
        const to = positions[m.end - 1]! + 1;
        decos.push(
          Decoration.inline(from, to, {
            class: 'entity-detected',
            'data-entity-id': m.entryId,
            ...colorStyle(ctx, m.entryId),
          }),
        );
      }
    }
  }
  return decos.length ? DecorationSet.create(doc, decos) : DecorationSet.empty;
}

/**
 * Underlines names and aliases of codex entries that aren't linked yet. Recomputed when the
 * text changes or when the app signals that entry names changed (meta `nameKey`).
 */
export function nameDetection(getCtx: () => EntityContext) {
  return Extension.create({
    name: 'nameDetection',
    addProseMirrorPlugins() {
      return [
        new Plugin<DecorationSet>({
          key: nameKey,
          state: {
            init: (_config, state) => detect(state.doc, getCtx()),
            apply: (tr, old) =>
              tr.docChanged || tr.getMeta(nameKey) ? detect(tr.doc, getCtx()) : old,
          },
          props: {
            decorations: (state) => nameKey.getState(state),
          },
        }),
      ];
    },
  });
}

/** Replace a range of text with a link to an entry. */
export function linkRange(
  editor: import('@tiptap/core').Editor,
  range: Range,
  id: string,
  label: string,
) {
  editor
    .chain()
    .focus()
    .insertContentAt(range, [{ type: 'entityLink', attrs: { id, label } }])
    .run();
}
