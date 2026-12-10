import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { Editor, Extensions, Range } from '@tiptap/core';
import { ReactRenderer } from '@tiptap/react';
import {
  createNameMatcher,
  linkedEntryCounts,
  type Entry,
  type EntryTemplate,
  type Scene,
} from '@wb/core/shared';
import { useEntries, useHiddenTypes, useHighlights, useTemplates } from '@/lib/queries';
import { useUi } from '@/app/store';
import {
  entityLink,
  nameDetection,
  nameKey,
  linkRange,
  type EntityContext,
  type MentionItem,
} from './extensions';
import { MentionList, type MentionListHandle, type MentionListProps } from './MentionList';
import { EntityOverlay } from './EntityOverlay';
import { useSceneEntities } from './sceneEntities';

export interface CreateRequest {
  editor: Editor;
  range: Range;
  name: string;
}

/** Current app data for the long-lived editor extensions. */
class LiveData {
  entries: Entry[] = [];
  templates: EntryTemplate[] = [];
  ctx: EntityContext;

  constructor(
    ctx: EntityContext,
    readonly requestCreate: (r: CreateRequest) => void,
  ) {
    this.ctx = ctx;
  }

  update(ctx: EntityContext, entries: Entry[], templates: EntryTemplate[]) {
    this.ctx = ctx;
    this.entries = entries;
    this.templates = templates;
  }
}

/** Rank entries for the @ list: names that start with the query first, then the rest. */
export function rankEntries(entries: Entry[], query: string, limit = 8): Entry[] {
  const q = query.trim().toLocaleLowerCase();
  if (!q) return entries.slice(0, limit);
  const scored: { e: Entry; score: number }[] = [];
  for (const e of entries) {
    const names = [e.name, ...e.aliases].map((n) => n.toLocaleLowerCase());
    let score = -1;
    for (const n of names) {
      if (n === q) score = Math.max(score, 3);
      else if (n.startsWith(q)) score = Math.max(score, 2);
      else if (n.split(/\s+/).some((w) => w.startsWith(q))) score = Math.max(score, 1);
      else if (n.includes(q)) score = Math.max(score, 0);
    }
    if (score >= 0) scored.push({ e, score });
  }
  return scored
    .sort((a, b) => b.score - a.score || a.e.name.localeCompare(b.e.name))
    .slice(0, limit)
    .map((s) => s.e);
}

/**
 * Codex referencing inside the manuscript editor: @mentions, name detection, hover cards
 * and quick-create. Returns the extensions (stable for the editor's lifetime) plus an
 * overlay to render next to the editor.
 */
export function useEntityExtensions(): {
  extensions: Extensions;
  onSaved?: (scene: Scene) => void;
  overlay: (editor: Editor) => ReactNode;
} {
  const qc = useQueryClient();
  const allEntries = useEntries();
  const hidden = useHiddenTypes();
  // Entries of switched-off tools are neither suggested after @ nor underlined as names.
  const entries = useMemo(
    () => ({ data: allEntries.data?.filter((e) => !hidden.has(e.type)) }),
    [allEntries.data, hidden],
  );
  const templates = useTemplates();
  const detectNames = useUi((s) => s.detectNames);
  const highlights = useHighlights();
  const matcher = useMemo(() => createNameMatcher(entries.data ?? []), [entries.data]);
  const ctx = useMemo<EntityContext>(
    () => ({
      matcher,
      detect: detectNames,
      highlights,
      types: new Map((allEntries.data ?? []).map((e) => [e.id, e.type])),
    }),
    [matcher, detectNames, highlights, allEntries.data],
  );
  const [createReq, setCreateReq] = useState<CreateRequest | null>(null);

  // The extensions live as long as the editor; they read current data from this object,
  // which NameSync keeps up to date (before redrawing, as child effects run first).
  const [live] = useState(() => new LiveData(ctx, setCreateReq));

  const extensions = useMemo<Extensions>(
    () => [
      entityLink({
        char: '@',
        items: ({ query }) => {
          const ranked: MentionItem[] = rankEntries(live.entries, query).map((e) => ({
            kind: 'entry',
            id: e.id,
            label: e.name,
            type: e.type,
            summary: e.summary,
          }));
          const q = query.trim();
          const exact = live.entries.some(
            (e) => e.name.toLocaleLowerCase() === q.toLocaleLowerCase(),
          );
          if (q && !exact) ranked.push({ kind: 'create', label: q });
          return ranked;
        },
        command: ({ editor, range, props }) => {
          const item = props as MentionItem;
          if (item.kind === 'entry') {
            editor
              .chain()
              .focus()
              .insertContentAt(range, [
                { type: 'entityLink', attrs: { id: item.id, label: item.label } },
                { type: 'text', text: ' ' },
              ])
              .run();
          } else {
            live.requestCreate({ editor, range, name: item.label });
          }
        },
        render: () => {
          let renderer: ReactRenderer<MentionListHandle, MentionListProps> | null = null;
          const place = (rect: DOMRect | null | undefined) => {
            const el = renderer?.element as HTMLElement | undefined;
            if (!el || !rect) return;
            el.style.position = 'fixed';
            el.style.zIndex = '50';
            el.style.left = `${Math.max(8, Math.min(rect.left, window.innerWidth - 320))}px`;
            el.style.maxWidth = `${window.innerWidth - 16}px`;
            const below = rect.bottom + 6;
            const height = el.offsetHeight || 280;
            el.style.top = `${below + height > window.innerHeight ? rect.top - height - 6 : below}px`;
          };
          return {
            onStart: (props) => {
              renderer = new ReactRenderer(MentionList, {
                props: { items: props.items, command: props.command, templates: live.templates },
                editor: props.editor,
              });
              document.body.appendChild(renderer.element);
              place(props.clientRect?.());
            },
            onUpdate: (props) => {
              renderer?.updateProps({
                items: props.items,
                command: props.command,
                templates: live.templates,
              });
              place(props.clientRect?.());
            },
            onKeyDown: (props) => {
              if (props.event.key === 'Escape') {
                renderer?.destroy();
                renderer?.element.remove();
                renderer = null;
                return true;
              }
              return renderer?.ref?.onKeyDown(props.event) ?? false;
            },
            onExit: () => {
              renderer?.destroy();
              renderer?.element.remove();
              renderer = null;
            },
          };
        },
      }),
      nameDetection(() => live.ctx),
    ],
    [live],
  );

  return {
    extensions,
    // Saving reindexes appearances on the server.
    onSaved: () => void qc.invalidateQueries({ queryKey: ['entry'] }),
    overlay: (editor) => (
      <>
        <NameSync
          editor={editor}
          live={live}
          ctx={ctx}
          entries={entries.data}
          templates={templates.data}
        />
        <EntityOverlay
          editor={editor}
          createReq={createReq}
          onCreateDone={(entry, req) => {
            setCreateReq(null);
            if (entry && req) linkRange(req.editor, req.range, entry.id, req.name);
          }}
          requestCreate={setCreateReq}
        />
      </>
    ),
  };
}

/**
 * Keeps the editor's data current, re-runs name detection when names or highlight settings
 * change, and reports the scene's entries to the panel.
 */
function NameSync({
  editor,
  live,
  ctx,
  entries,
  templates,
}: {
  editor: Editor;
  live: LiveData;
  ctx: EntityContext;
  entries?: Entry[];
  templates?: EntryTemplate[];
}) {
  const setIds = useSceneEntities((s) => s.set);
  const matcher = ctx.matcher;

  useEffect(() => {
    live.update(ctx, entries ?? [], templates ?? []);
  }, [live, ctx, entries, templates]);

  useEffect(() => {
    if (editor.isDestroyed) return;
    editor.view.dispatch(editor.state.tr.setMeta(nameKey, true).setMeta('addToHistory', false));
  }, [editor, ctx]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const compute = () => {
      const counts = linkedEntryCounts(editor.getJSON());
      for (const m of matcher.find(editor.getText({ blockSeparator: '\n\n' }))) {
        counts[m.entryId] = (counts[m.entryId] ?? 0) + 1;
      }
      setIds(
        Object.entries(counts)
          .sort((a, b) => b[1] - a[1])
          .map(([id]) => id),
      );
    };
    const onUpdate = () => {
      clearTimeout(timer);
      timer = setTimeout(compute, 300);
    };
    compute();
    editor.on('update', onUpdate);
    return () => {
      clearTimeout(timer);
      editor.off('update', onUpdate);
      setIds([]);
    };
  }, [editor, matcher, setIds]);

  return null;
}
