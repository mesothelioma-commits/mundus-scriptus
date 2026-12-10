import { useEffect, useRef, useState } from 'react';
import type { Editor } from '@tiptap/core';
import { BubbleMenu } from '@tiptap/react/menus';
import { EyeOff, Link2, MessageSquarePlus, Plus, Unlink } from 'lucide-react';
import type { Entry, EntryTemplate } from '@wb/core/shared';
import { assetUrl } from '@/lib/api';
import { useEntries, useHiddenTypes, useTemplates } from '@/lib/queries';
import { useUi } from '@/app/store';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Portrait } from '@/components/ui/Portrait';
import { EntryList } from '@/components/EntryPicker';
import { NewEntryDialog } from '@/features/codex/CodexView';
import { linkRange } from './extensions';
import { startComment, useCommentsUi } from '@/features/comments/store';
import type { CreateRequest } from './useEntityExtensions';
import { useEntryUnderline } from './HighlightSettings';

/** A short selection within one paragraph could be a name: offer to make or link an entry. */
function nameLike(editor: Editor) {
  const { from, to, $from, $to } = editor.state.selection;
  return $from.sameParent($to) && editor.state.doc.textBetween(from, to).length <= 80;
}

interface Hover {
  id: string;
  kind: 'link' | 'detected';
  el: HTMLElement;
  rect: DOMRect;
}

export function EntityOverlay({
  editor,
  createReq,
  onCreateDone,
  requestCreate,
}: {
  editor: Editor;
  createReq: CreateRequest | null;
  onCreateDone: (entry: Entry | null, req: CreateRequest | null) => void;
  requestCreate: (r: CreateRequest) => void;
}) {
  const entries = useEntries();
  const templates = useTemplates();
  const hidden = useHiddenTypes();
  const showInPanel = useUi((s) => s.showInPanel);
  const underline = useEntryUnderline();
  const [hover, setHover] = useState<Hover | null>(null);
  const [linkReq, setLinkReq] = useState<{ from: number; to: number; text: string } | null>(null);
  const showTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // Hover cards for linked and detected names.
  useEffect(() => {
    const dom = editor.view.dom as HTMLElement;
    const target = (e: Event) =>
      (e.target as HTMLElement).closest<HTMLElement>('.entity-mention, .entity-detected');
    let pointer = { x: 0, y: 0 };
    const track = (e: MouseEvent) => (pointer = { x: e.clientX, y: e.clientY });
    const show = (hovered: HTMLElement, delay: number) => {
      clearTimeout(hideTimer.current);
      clearTimeout(showTimer.current);
      showTimer.current = setTimeout(() => {
        // Name underlines are redrawn as the text changes (saving, new entries), so the
        // element hovered a moment ago may have been replaced: use whatever is under the pointer.
        const el = hovered.isConnected
          ? hovered
          : document
              .elementFromPoint(pointer.x, pointer.y)
              ?.closest<HTMLElement>('.entity-mention, .entity-detected');
        const id = el?.dataset.entityId;
        if (!el || !id) return;
        setHover({
          id,
          el,
          rect: el.getBoundingClientRect(),
          kind: el.classList.contains('entity-mention') ? 'link' : 'detected',
        });
      }, delay);
    };
    const over = (e: MouseEvent) => {
      const el = target(e);
      if (el) show(el, 350);
    };
    const out = (e: MouseEvent) => {
      if (!target(e)) return;
      clearTimeout(showTimer.current);
      hideTimer.current = setTimeout(() => setHover(null), 250);
    };
    const click = (e: MouseEvent) => {
      const el = target(e);
      if (!el) return;
      if (el.classList.contains('entity-mention') && el.dataset.entityId)
        showInPanel(el.dataset.entityId);
      else show(el, 0);
    };
    dom.addEventListener('mousemove', track);
    dom.addEventListener('mouseover', over);
    dom.addEventListener('mouseout', out);
    dom.addEventListener('click', click);
    const hideNow = () => setHover(null);
    editor.on('update', hideNow);
    return () => {
      dom.removeEventListener('mousemove', track);
      dom.removeEventListener('mouseover', over);
      dom.removeEventListener('mouseout', out);
      dom.removeEventListener('click', click);
      editor.off('update', hideNow);
      clearTimeout(showTimer.current);
      clearTimeout(hideTimer.current);
    };
  }, [editor, showInPanel]);

  // Touch screens have no "pointer left the card": a tap anywhere else closes it.
  useEffect(() => {
    if (!hover) return;
    const away = (e: PointerEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest('[role="tooltip"], .entity-mention, .entity-detected')) return;
      setHover(null);
    };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [hover]);

  /** Document range covered by a hovered element. */
  const rangeOf = (el: HTMLElement) => {
    const from = editor.view.posAtDOM(el, 0);
    return { from, to: from + (el.textContent?.length ?? 0) };
  };

  const linkDetected = (h: Hover) => {
    const { from, to } = rangeOf(h.el);
    linkRange(editor, { from, to }, h.id, h.el.textContent ?? '');
    setHover(null);
  };

  const unlink = (h: Hover) => {
    // The link is a single inline node; find it next to the DOM position.
    const pos = editor.view.posAtDOM(h.el, 0);
    const { doc, schema } = editor.state;
    for (const p of [pos, pos - 1]) {
      const node = p >= 0 ? doc.nodeAt(p) : null;
      if (node?.type.name === 'entityLink') {
        const label = (node.attrs.label as string) || ' ';
        editor.view.dispatch(editor.state.tr.replaceWith(p, p + 1, schema.text(label)));
        break;
      }
    }
    setHover(null);
  };

  const entry = hover ? entries.data?.find((e) => e.id === hover.id) : undefined;
  const template = entry ? templates.data?.find((t) => t.type === entry.type) : undefined;

  return (
    <>
      {hover && (
        <HoverCard
          hover={hover}
          entry={entry}
          template={template}
          onEnter={() => clearTimeout(hideTimer.current)}
          onLeave={() => (hideTimer.current = setTimeout(() => setHover(null), 200))}
          onOpen={() => {
            showInPanel(hover.id);
            setHover(null);
          }}
          onLink={() => linkDetected(hover)}
          onUnlink={() => unlink(hover)}
          onMute={() => {
            underline.set(hover.id, false);
            setHover(null);
          }}
        />
      )}

      <BubbleMenu
        editor={editor}
        pluginKey="quickCreate"
        shouldShow={({ state }) => {
          const { from, to, empty } = state.selection;
          return !empty && state.doc.textBetween(from, to, ' ').trim().length > 0;
        }}
        options={{ placement: 'top', offset: 8 }}
      >
        <div
          className="flex items-center gap-0.5 rounded-card border bg-raised p-1 shadow-pop"
          role="toolbar"
          aria-label="Selection"
        >
          {nameLike(editor) && (
            <>
              <Button
                variant="quiet"
                size="sm"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  const { from, to } = editor.state.selection;
                  requestCreate({
                    editor,
                    range: { from, to },
                    name: editor.state.doc.textBetween(from, to).trim(),
                  });
                }}
              >
                <Plus className="size-3.5" /> Create entry
              </Button>
              <Button
                variant="quiet"
                size="sm"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  const { from, to } = editor.state.selection;
                  setLinkReq({ from, to, text: editor.state.doc.textBetween(from, to).trim() });
                }}
              >
                <Link2 className="size-3.5" /> Link to entry
              </Button>
            </>
          )}
          <Button
            variant="quiet"
            size="sm"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              const sceneId = useCommentsUi.getState().sceneId;
              if (sceneId) startComment(editor, sceneId);
            }}
          >
            <MessageSquarePlus className="size-3.5" /> Comment
          </Button>
        </div>
      </BubbleMenu>

      <NewEntryDialog
        open={!!createReq}
        onOpenChange={(o) => !o && onCreateDone(null, null)}
        templates={(templates.data ?? []).filter((t) => !hidden.has(t.type))}
        defaultType={guessType(templates.data ?? [])}
        defaultName={createReq?.name ?? ''}
        onCreated={(e) => onCreateDone(e, createReq)}
      />

      <Dialog
        open={!!linkReq}
        onOpenChange={(o) => !o && setLinkReq(null)}
        title={`Link “${linkReq?.text ?? ''}”`}
        description="The text stays as written and becomes a link to the entry you choose."
        width="w-[26rem]"
      >
        {linkReq && (
          <EntryList
            initialQuery={linkReq.text}
            onPick={(e) => {
              linkRange(editor, { from: linkReq.from, to: linkReq.to }, e.id, linkReq.text);
              setLinkReq(null);
            }}
            onCreate={(name) => {
              const req = {
                editor,
                range: { from: linkReq.from, to: linkReq.to },
                name: linkReq.text,
              };
              setLinkReq(null);
              requestCreate({ ...req, name: name || req.name });
            }}
          />
        )}
      </Dialog>
    </>
  );
}

function guessType(templates: EntryTemplate[]): string {
  return templates.find((t) => t.type === 'character')?.type ?? templates[0]?.type ?? '';
}

function HoverCard({
  hover,
  entry,
  template,
  onEnter,
  onLeave,
  onOpen,
  onLink,
  onUnlink,
  onMute,
}: {
  hover: Hover;
  entry?: Entry;
  template?: EntryTemplate;
  onEnter: () => void;
  onLeave: () => void;
  onOpen: () => void;
  onLink: () => void;
  onUnlink: () => void;
  onMute: () => void;
}) {
  const width = Math.min(304, window.innerWidth - 16);
  const left = Math.max(8, Math.min(hover.rect.left, window.innerWidth - width - 8));
  const below = hover.rect.bottom + 8;
  const style: React.CSSProperties =
    below + 260 > window.innerHeight
      ? { left, bottom: window.innerHeight - hover.rect.top + 8, width }
      : { left, top: below, width };

  const facts =
    entry && template
      ? template.fields
          .filter((f) => f.kind === 'text' || f.kind === 'select' || f.kind === 'number')
          .map((f) => ({ label: f.label, value: entry.fields[f.key] }))
          .filter((f) => f.value !== undefined && f.value !== null && f.value !== '')
          .slice(0, 3)
      : [];

  return (
    <aside
      role="tooltip"
      onMouseEnter={onEnter}
      onMouseLeave={onLeave}
      className="popover-content fixed z-50 rounded-card border bg-raised p-4 shadow-pop"
      style={style}
    >
      {!entry ? (
        <>
          <p className="text-sm">This entry was deleted.</p>
          {hover.kind === 'link' && (
            <Button variant="quiet" size="sm" className="mt-2" onClick={onUnlink}>
              <Unlink className="size-3.5" /> Make plain text
            </Button>
          )}
        </>
      ) : (
        <>
          <div className="flex gap-3">
            <Portrait
              shape={template?.shape ?? 'circle'}
              name={entry.name}
              image={assetUrl(entry.image)}
              size="3rem"
            />
            <div className="min-w-0">
              <div className="truncate font-heading text-lg">{entry.name}</div>
              <div className="text-sm text-muted">{template?.label ?? entry.type}</div>
            </div>
          </div>
          {entry.summary && <p className="mt-3 line-clamp-4 text-sm">{entry.summary}</p>}
          {facts.length > 0 && (
            <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
              {facts.map((f) => (
                <div key={f.label} className="contents">
                  <dt className="text-muted">{f.label}</dt>
                  <dd className="truncate">{String(f.value)}</dd>
                </div>
              ))}
            </dl>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            <Button size="sm" onClick={onOpen}>
              Open in panel
            </Button>
            {hover.kind === 'detected' ? (
              <>
                <Button size="sm" variant="secondary" onClick={onLink}>
                  <Link2 className="size-3.5" /> Link
                </Button>
                <Button
                  size="sm"
                  variant="quiet"
                  onClick={onMute}
                  title="Stop underlining this name. Turn it back on from the highlighting button in the toolbar."
                >
                  <EyeOff className="size-3.5" /> Don’t underline
                </Button>
              </>
            ) : (
              <Button size="sm" variant="quiet" onClick={onUnlink}>
                <Unlink className="size-3.5" /> Unlink
              </Button>
            )}
          </div>
        </>
      )}
    </aside>
  );
}
