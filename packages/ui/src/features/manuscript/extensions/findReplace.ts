import { Extension } from '@tiptap/core';
import type { Node as PMNode } from '@tiptap/pm/model';
import {
  Plugin,
  PluginKey,
  TextSelection,
  type EditorState,
  type Transaction,
} from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';

export interface FindState {
  query: string;
  caseSensitive: boolean;
  matches: { from: number; to: number }[];
  current: number;
}

export const findKey = new PluginKey<FindState>('find');

const EMPTY: FindState = { query: '', caseSensitive: false, matches: [], current: 0 };

function escapeRegExp(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** All matches of `query` in the document, as document positions. */
export function findMatches(doc: PMNode, query: string, caseSensitive: boolean) {
  if (!query) return [];
  const re = new RegExp(escapeRegExp(query), caseSensitive ? 'g' : 'gi');
  const out: { from: number; to: number }[] = [];
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true;
    // Map text offsets back to positions, skipping inline atoms (mentions count as one char).
    let text = '';
    const offsets: number[] = [];
    node.forEach((child, offset) => {
      if (child.isText) {
        for (let i = 0; i < child.text!.length; i++) offsets.push(pos + 1 + offset + i);
        text += child.text;
      } else {
        offsets.push(pos + 1 + offset);
        text += '￼';
      }
    });
    for (const m of text.matchAll(re)) {
      if (!m[0]) continue;
      const start = offsets[m.index!]!;
      const end = offsets[m.index! + m[0].length - 1]! + 1;
      out.push({ from: start, to: end });
    }
    return false;
  });
  return out;
}

function recompute(state: FindState, doc: PMNode): FindState {
  const matches = findMatches(doc, state.query, state.caseSensitive);
  return { ...state, matches, current: Math.min(state.current, Math.max(matches.length - 1, 0)) };
}

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    find: {
      setFind: (query: string, caseSensitive?: boolean) => ReturnType;
      findNext: () => ReturnType;
      findPrev: () => ReturnType;
      replaceCurrent: (replacement: string) => ReturnType;
      replaceAll: (replacement: string) => ReturnType;
      clearFind: () => ReturnType;
    };
  }
}

function select(tr: Transaction, state: FindState) {
  const m = state.matches[state.current];
  if (m) tr.setSelection(TextSelection.create(tr.doc, m.from, m.to)).scrollIntoView();
  return tr;
}

const getFind = (s: EditorState) => findKey.getState(s) ?? EMPTY;

export const FindReplace = Extension.create({
  name: 'findReplace',

  addCommands() {
    return {
      setFind:
        (query, caseSensitive = false) =>
        ({ tr, dispatch, state }) => {
          const next = recompute({ query, caseSensitive, matches: [], current: 0 }, state.doc);
          // Start from the first match after the cursor.
          const from = state.selection.from;
          const idx = next.matches.findIndex((m) => m.from >= from);
          next.current = idx === -1 ? 0 : idx;
          if (dispatch) select(tr.setMeta(findKey, next), next);
          return true;
        },
      findNext:
        () =>
        ({ tr, dispatch, state }) => {
          const s = getFind(state);
          if (!s.matches.length) return false;
          const next = { ...s, current: (s.current + 1) % s.matches.length };
          if (dispatch) select(tr.setMeta(findKey, next), next);
          return true;
        },
      findPrev:
        () =>
        ({ tr, dispatch, state }) => {
          const s = getFind(state);
          if (!s.matches.length) return false;
          const next = { ...s, current: (s.current - 1 + s.matches.length) % s.matches.length };
          if (dispatch) select(tr.setMeta(findKey, next), next);
          return true;
        },
      replaceCurrent:
        (replacement) =>
        ({ tr, dispatch, state }) => {
          const s = getFind(state);
          const m = s.matches[s.current];
          if (!m) return false;
          if (dispatch) {
            if (replacement) tr.insertText(replacement, m.from, m.to);
            else tr.delete(m.from, m.to);
          }
          return true;
        },
      replaceAll:
        (replacement) =>
        ({ tr, dispatch, state }) => {
          const s = getFind(state);
          if (!s.matches.length) return false;
          if (dispatch) {
            // Replace from the end so earlier positions stay valid.
            for (const m of [...s.matches].reverse()) {
              if (replacement) tr.insertText(replacement, m.from, m.to);
              else tr.delete(m.from, m.to);
            }
          }
          return true;
        },
      clearFind:
        () =>
        ({ tr, dispatch }) => {
          if (dispatch) tr.setMeta(findKey, EMPTY);
          return true;
        },
    };
  },

  addProseMirrorPlugins() {
    return [
      new Plugin<FindState>({
        key: findKey,
        state: {
          init: () => EMPTY,
          apply(tr, value) {
            const meta = tr.getMeta(findKey) as FindState | undefined;
            if (meta) return meta;
            if (tr.docChanged && value.query) return recompute(value, tr.doc);
            return value;
          },
        },
        props: {
          decorations(state) {
            const s = getFind(state);
            if (!s.matches.length) return DecorationSet.empty;
            return DecorationSet.create(
              state.doc,
              s.matches.map((m, i) =>
                Decoration.inline(m.from, m.to, {
                  class: i === s.current ? 'find-match find-current' : 'find-match',
                }),
              ),
            );
          },
        },
      }),
    ];
  },
});
