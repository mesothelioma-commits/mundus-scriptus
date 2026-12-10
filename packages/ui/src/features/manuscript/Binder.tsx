import { useState, type DragEvent, type ReactNode } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  FilePlus,
  FolderPlus,
  MoreHorizontal,
  Plus,
} from 'lucide-react';
import {
  cleanTitle,
  usuallyUnnumbered,
  type BinderBook,
  type BinderChapter,
  type DraftKind,
  type SceneMeta,
  type SceneStatus,
} from '@wb/core/shared';
import { del, patch, post } from '@/lib/api';
import { useBinder, useBinderMutation } from '@/lib/queries';
import { useUi } from '@/app/store';
import { cn } from '@/lib/cn';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog, Dialog } from '@/components/ui/Dialog';
import { FieldRow, Input } from '@/components/ui/Field';
import { Menu, MenuItem, MenuLabel, MenuSeparator } from '@/components/ui/Menu';
import { ResizeHandle } from '@/components/ui/ResizeHandle';
import { toastError } from '@/components/ui/Toast';
import { ExportBookDialog } from '@/features/export/ExportBookDialog';
import { BookDetailsDialog } from '@/features/export/BookDetailsDialog';
import { DraftChip } from '@/features/drafts/DraftChip';
import { NewDraftDialog } from '@/features/drafts/NewDraftDialog';
import { DraftsDialog } from '@/features/drafts/DraftsDialog';
import { labelBinder } from './labels';

export const STATUS_LABEL: Record<SceneStatus, string> = {
  idea: 'Idea',
  draft: 'Draft',
  revised: 'Revised',
  final: 'Final',
};

export const STATUS_DOT: Record<SceneStatus, string> = {
  idea: 'border border-muted bg-transparent',
  draft: 'bg-warning',
  revised: 'bg-accent',
  final: 'bg-success',
};

type DragItem = { kind: 'scene' | 'chapter'; id: string };
const DRAG_MIME = 'application/x-wb-binder';

/** Rename and delete prompts are shared by every row. */
type Prompt =
  | {
      kind: 'rename';
      target: 'book' | 'chapter' | 'scene';
      id: string;
      title: string;
      /** Chapters only: whether it is numbered. */
      numbered?: boolean;
    }
  | {
      kind: 'delete';
      target: 'book' | 'chapter' | 'scene';
      id: string;
      title: string;
      detail: string;
    }
  | null;

export function Binder({
  words,
  inDrawer = false,
  onPicked,
}: {
  words: Record<string, number>;
  /** Shown in a drawer on small screens: fills it, no width or resize handle of its own. */
  inDrawer?: boolean;
  /** Told when a scene is opened from the binder (the drawer closes). */
  onPicked?: () => void;
}) {
  const binder = useBinder();
  const { sceneId, openScene, showShelf, binderWidth, setBinderWidth } = useUi();
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [prompt, setPrompt] = useState<Prompt>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const [exporting, setExporting] = useState<BinderBook | null>(null);
  const [detailsFor, setDetailsFor] = useState<string | null>(null);
  const [newDraft, setNewDraft] = useState<{ book: BinderBook; kind: DraftKind } | null>(null);
  const [browsing, setBrowsing] = useState<{ bookId: string; sceneId?: string } | null>(null);

  const mutate = useBinderMutation(async (fn: () => Promise<unknown>) => fn());
  const run = (fn: () => Promise<unknown>) => mutate.mutateAsync(fn).catch(toastError);

  const books = binder.data ?? [];
  const series = books.length > 1;
  const labels = labelBinder(books);

  const addBook = () =>
    run(async () => {
      const book = await post<{ id: string }>('/books', { title: `Book ${books.length + 1}` });
      const chapter = await post<{ id: string }>('/chapters', { bookId: book.id, title: '' });
      const scene = await post<{ id: string }>('/scenes', { chapterId: chapter.id, title: '' });
      openScene(scene.id);
    });

  const addChapter = (book: BinderBook) =>
    run(async () => {
      const chapter = await post<{ id: string }>('/chapters', { bookId: book.id, title: '' });
      const scene = await post<{ id: string }>('/scenes', { chapterId: chapter.id, title: '' });
      openScene(scene.id);
    });

  const addScene = (chapter: BinderChapter) =>
    run(async () => {
      const scene = await post<{ id: string }>('/scenes', { chapterId: chapter.id, title: '' });
      setCollapsed((c) => ({ ...c, [chapter.id]: false }));
      openScene(scene.id);
    });

  const setStatus = (scene: SceneMeta, status: SceneStatus) =>
    run(() => patch(`/scenes/${scene.id}`, { status }));

  /** Move a scene before another scene (or to the end of a chapter). */
  const moveScene = (id: string, chapterId: string, beforeId: string | null) =>
    run(async () => {
      const target = books.flatMap((b) => b.chapters).find((c) => c.id === chapterId);
      if (!target) return;
      const source = books
        .flatMap((b) => b.chapters)
        .find((c) => c.scenes.some((s) => s.id === id));
      if (source?.id !== chapterId) await patch(`/scenes/${id}`, { chapterId });
      const ids = target.scenes.map((s) => s.id).filter((s) => s !== id);
      const at = beforeId ? ids.indexOf(beforeId) : -1;
      ids.splice(at === -1 ? ids.length : at, 0, id);
      await post('/scenes/reorder', { ids });
    });

  const moveChapter = (id: string, bookId: string, beforeId: string | null) =>
    run(async () => {
      const target = books.find((b) => b.id === bookId);
      if (!target) return;
      const source = books.find((b) => b.chapters.some((c) => c.id === id));
      if (source?.id !== bookId) await patch(`/chapters/${id}`, { bookId });
      const ids = target.chapters.map((c) => c.id).filter((c) => c !== id);
      const at = beforeId ? ids.indexOf(beforeId) : -1;
      ids.splice(at === -1 ? ids.length : at, 0, id);
      await post('/chapters/reorder', { ids });
    });

  const shiftScene = (chapter: BinderChapter, index: number, delta: number) => {
    const ids = chapter.scenes.map((s) => s.id);
    const j = index + delta;
    if (j < 0 || j >= ids.length) return;
    [ids[index], ids[j]] = [ids[j]!, ids[index]!];
    void run(() => post('/scenes/reorder', { ids }));
  };

  const shiftChapter = (book: BinderBook, index: number, delta: number) => {
    const ids = book.chapters.map((c) => c.id);
    const j = index + delta;
    if (j < 0 || j >= ids.length) return;
    [ids[index], ids[j]] = [ids[j]!, ids[index]!];
    void run(() => post('/chapters/reorder', { ids }));
  };

  const onDragStart = (e: DragEvent, item: DragItem) => {
    e.dataTransfer.setData(DRAG_MIME, JSON.stringify(item));
    e.dataTransfer.effectAllowed = 'move';
  };
  const readDrag = (e: DragEvent): DragItem | null => {
    try {
      return JSON.parse(e.dataTransfer.getData(DRAG_MIME)) as DragItem;
    } catch {
      return null;
    }
  };
  const allowDrop = (e: DragEvent, key: string) => {
    if (!e.dataTransfer.types.includes(DRAG_MIME)) return;
    e.preventDefault();
    setDropTarget(key);
  };

  const sceneTotal = (c: BinderChapter) =>
    c.scenes.reduce((n, s) => n + (words[s.id] ?? s.wordCount), 0);

  return (
    <nav
      aria-label="Manuscript"
      className={
        inDrawer
          ? 'flex h-full w-full flex-col bg-surface'
          : 'relative flex h-full w-[16rem] shrink-0 flex-col border-r bg-surface'
      }
      style={binderWidth && !inDrawer ? { width: binderWidth, maxWidth: '35vw' } : undefined}
    >
      {!inDrawer && (
        <ResizeHandle
          label="Resize binder"
          side="right"
          width={binderWidth}
          min={192}
          max={480}
          onChange={setBinderWidth}
          onReset={() => setBinderWidth(null)}
        />
      )}
      <div className="flex items-center justify-between border-b px-3 py-2 max-sm:flex-wrap max-sm:gap-y-2">
        <button
          type="button"
          onClick={showShelf}
          title="All books"
          className="flex items-center gap-1 font-ui text-sm font-medium text-muted hover:text-ink"
        >
          <ChevronLeft className="size-3.5" />
          {series ? 'All books' : 'Books'}
        </button>
        <Menu
          align="end"
          trigger={
            <Button variant="quiet" size="icon-sm" aria-label="Add to manuscript">
              <Plus className="size-4" />
            </Button>
          }
        >
          {books.length === 1 && (
            <MenuItem
              icon={<FolderPlus className="size-4" />}
              onSelect={() => addChapter(books[0]!)}
            >
              New chapter
            </MenuItem>
          )}
          <MenuItem icon={<FilePlus className="size-4" />} onSelect={addBook}>
            {series ? 'New book' : 'New book (make this a series)'}
          </MenuItem>
        </Menu>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto py-2" onDragEnd={() => setDropTarget(null)}>
        {books.map((book, bi) => (
          <section key={book.id} className="mb-2">
            <Row
              depth={0}
              label={book.title}
              className="font-heading text-md"
              trailing={
                <DraftChip
                  book={book}
                  onNew={(kind) => setNewDraft({ book, kind })}
                  onBrowse={() => setBrowsing({ bookId: book.id })}
                />
              }
              menu={
                <>
                  <MenuItem onSelect={() => addChapter(book)}>New chapter</MenuItem>
                  <MenuItem
                    onSelect={() =>
                      setPrompt({ kind: 'rename', target: 'book', id: book.id, title: book.title })
                    }
                  >
                    Rename book
                  </MenuItem>
                  <MenuItem onSelect={() => setDetailsFor(book.id)}>
                    Book details (title page, copyright)…
                  </MenuItem>
                  <MenuItem onSelect={() => setExporting(book)}>Export book…</MenuItem>
                  <MenuItem onSelect={() => setNewDraft({ book, kind: 'draft' })}>
                    Start a new draft…
                  </MenuItem>
                  {series && (
                    <>
                      <MenuItem
                        disabled={bi === 0}
                        onSelect={() =>
                          run(() =>
                            post('/books/reorder', {
                              ids: swap(
                                books.map((b) => b.id),
                                bi,
                                bi - 1,
                              ),
                            }),
                          )
                        }
                      >
                        Move up
                      </MenuItem>
                      <MenuItem
                        disabled={bi === books.length - 1}
                        onSelect={() =>
                          run(() =>
                            post('/books/reorder', {
                              ids: swap(
                                books.map((b) => b.id),
                                bi,
                                bi + 1,
                              ),
                            }),
                          )
                        }
                      >
                        Move down
                      </MenuItem>
                    </>
                  )}
                  <MenuSeparator />
                  <MenuItem
                    danger
                    onSelect={() =>
                      setPrompt({
                        kind: 'delete',
                        target: 'book',
                        id: book.id,
                        title: book.title,
                        detail: `This deletes ${book.chapters.length} chapters and every scene in them.`,
                      })
                    }
                  >
                    Delete book
                  </MenuItem>
                </>
              }
              dropActive={dropTarget === `book-end:${book.id}`}
              onDragOver={(e) => allowDrop(e, `book-end:${book.id}`)}
              onDrop={(e) => {
                const item = readDrag(e);
                setDropTarget(null);
                if (item?.kind === 'chapter') void moveChapter(item.id, book.id, null);
              }}
            />

            {book.chapters.map((chapter, ci) => {
              const open = !collapsed[chapter.id];
              return (
                <div key={chapter.id}>
                  <Row
                    depth={1}
                    label={labels.chapter.get(chapter.id) ?? chapter.title}
                    display={
                      <PartLabel
                        number={
                          chapter.numbered
                            ? `Chapter ${labels.chapterNumber.get(chapter.id) ?? ''}`
                            : null
                        }
                        title={cleanTitle(chapter.title)}
                        fallback="Untitled chapter"
                      />
                    }
                    meta={sceneTotal(chapter).toLocaleString()}
                    expanded={open}
                    onToggle={() => setCollapsed((c) => ({ ...c, [chapter.id]: open }))}
                    draggable
                    onDragStart={(e) => onDragStart(e, { kind: 'chapter', id: chapter.id })}
                    dropActive={dropTarget === `chapter:${chapter.id}`}
                    onDragOver={(e) => allowDrop(e, `chapter:${chapter.id}`)}
                    onDrop={(e) => {
                      const item = readDrag(e);
                      setDropTarget(null);
                      if (item?.kind === 'chapter' && item.id !== chapter.id)
                        void moveChapter(item.id, book.id, chapter.id);
                      if (item?.kind === 'scene') void moveScene(item.id, chapter.id, null);
                    }}
                    menu={
                      <>
                        <MenuItem onSelect={() => addScene(chapter)}>New scene</MenuItem>
                        <MenuItem
                          onSelect={() =>
                            setPrompt({
                              kind: 'rename',
                              target: 'chapter',
                              id: chapter.id,
                              title: cleanTitle(chapter.title),
                              numbered: chapter.numbered,
                            })
                          }
                        >
                          Rename chapter
                        </MenuItem>
                        <MenuItem
                          onSelect={() =>
                            run(() =>
                              patch(`/chapters/${chapter.id}`, { numbered: !chapter.numbered }),
                            )
                          }
                        >
                          {chapter.numbered ? 'Don’t number this chapter' : 'Number this chapter'}
                        </MenuItem>
                        <MenuItem disabled={ci === 0} onSelect={() => shiftChapter(book, ci, -1)}>
                          Move up
                        </MenuItem>
                        <MenuItem
                          disabled={ci === book.chapters.length - 1}
                          onSelect={() => shiftChapter(book, ci, 1)}
                        >
                          Move down
                        </MenuItem>
                        <MenuSeparator />
                        <MenuItem
                          danger
                          onSelect={() =>
                            setPrompt({
                              kind: 'delete',
                              target: 'chapter',
                              id: chapter.id,
                              title: labels.chapter.get(chapter.id) ?? chapter.title,
                              detail: `This deletes ${chapter.scenes.length} scenes.`,
                            })
                          }
                        >
                          Delete chapter
                        </MenuItem>
                      </>
                    }
                  />
                  {open &&
                    chapter.scenes.map((scene, si) => (
                      <Row
                        key={scene.id}
                        depth={2}
                        label={labels.scene.get(scene.id) ?? scene.title}
                        display={
                          <PartLabel number={`Scene ${si + 1}`} title={cleanTitle(scene.title)} />
                        }
                        active={scene.id === sceneId}
                        onClick={() => {
                          openScene(scene.id);
                          onPicked?.();
                        }}
                        leading={
                          <span
                            className={cn('size-2 shrink-0 rounded-full', STATUS_DOT[scene.status])}
                            title={STATUS_LABEL[scene.status]}
                          />
                        }
                        meta={(words[scene.id] ?? scene.wordCount).toLocaleString()}
                        draggable
                        onDragStart={(e) => onDragStart(e, { kind: 'scene', id: scene.id })}
                        dropActive={dropTarget === `scene:${scene.id}`}
                        onDragOver={(e) => allowDrop(e, `scene:${scene.id}`)}
                        onDrop={(e) => {
                          const item = readDrag(e);
                          setDropTarget(null);
                          if (item?.kind === 'scene' && item.id !== scene.id)
                            void moveScene(item.id, chapter.id, scene.id);
                        }}
                        menu={
                          <>
                            <MenuItem
                              onSelect={() =>
                                setPrompt({
                                  kind: 'rename',
                                  target: 'scene',
                                  id: scene.id,
                                  title: cleanTitle(scene.title),
                                })
                              }
                            >
                              Rename scene
                            </MenuItem>
                            <MenuItem
                              onSelect={() => setBrowsing({ bookId: book.id, sceneId: scene.id })}
                            >
                              Earlier versions…
                            </MenuItem>
                            <MenuItem
                              disabled={si === 0}
                              onSelect={() => shiftScene(chapter, si, -1)}
                            >
                              Move up
                            </MenuItem>
                            <MenuItem
                              disabled={si === chapter.scenes.length - 1}
                              onSelect={() => shiftScene(chapter, si, 1)}
                            >
                              Move down
                            </MenuItem>
                            {/* For touch screens, where dragging rows isn't available. */}
                            {ci > 0 && (
                              <MenuItem
                                onSelect={() =>
                                  void moveScene(scene.id, book.chapters[ci - 1]!.id, null)
                                }
                              >
                                Move to previous chapter
                              </MenuItem>
                            )}
                            {ci < book.chapters.length - 1 && (
                              <MenuItem
                                onSelect={() =>
                                  void moveScene(
                                    scene.id,
                                    book.chapters[ci + 1]!.id,
                                    book.chapters[ci + 1]!.scenes[0]?.id ?? null,
                                  )
                                }
                              >
                                Move to next chapter
                              </MenuItem>
                            )}
                            <MenuSeparator />
                            <MenuLabel>Status</MenuLabel>
                            {(Object.keys(STATUS_LABEL) as SceneStatus[]).map((st) => (
                              <MenuItem
                                key={st}
                                icon={
                                  <span className={cn('size-2 rounded-full', STATUS_DOT[st])} />
                                }
                                onSelect={() => setStatus(scene, st)}
                              >
                                {STATUS_LABEL[st]}
                                {scene.status === st ? ' (current)' : ''}
                              </MenuItem>
                            ))}
                            <MenuSeparator />
                            <MenuItem
                              danger
                              onSelect={() =>
                                setPrompt({
                                  kind: 'delete',
                                  target: 'scene',
                                  id: scene.id,
                                  title: labels.scene.get(scene.id) ?? scene.title,
                                  detail: 'Its text is deleted too.',
                                })
                              }
                            >
                              Delete scene
                            </MenuItem>
                          </>
                        }
                      />
                    ))}
                  {open && (
                    <button
                      type="button"
                      onClick={() => addScene(chapter)}
                      className="ml-9 flex h-7 items-center gap-1.5 text-sm text-muted hover:text-accent"
                    >
                      <Plus className="size-3.5" /> Scene
                    </button>
                  )}
                </div>
              );
            })}
          </section>
        ))}
      </div>

      {exporting && (
        <ExportBookDialog
          book={exporting}
          open={!!exporting}
          onOpenChange={(o) => !o && setExporting(null)}
        />
      )}
      {newDraft && (
        <NewDraftDialog
          key={`${newDraft.book.id}:${newDraft.kind}`}
          book={newDraft.book}
          kind={newDraft.kind}
          open
          onOpenChange={(o) => !o && setNewDraft(null)}
        />
      )}
      {browsing && (
        <DraftsDialog
          bookId={browsing.bookId}
          sceneId={browsing.sceneId}
          open
          onOpenChange={(o) => !o && setBrowsing(null)}
        />
      )}
      {detailsFor && (
        <BookDetailsDialog
          bookId={detailsFor}
          open={!!detailsFor}
          onOpenChange={(o) => !o && setDetailsFor(null)}
        />
      )}
      <RenamePrompt
        prompt={prompt?.kind === 'rename' ? prompt : null}
        onClose={() => setPrompt(null)}
        onSave={(title, numbered) => {
          if (prompt?.kind !== 'rename') return;
          const path = { book: '/books', chapter: '/chapters', scene: '/scenes' }[prompt.target];
          const body = prompt.target === 'chapter' ? { title, numbered } : { title };
          void run(() => patch(`${path}/${prompt.id}`, body)).then(() => setPrompt(null));
        }}
      />
      <ConfirmDialog
        open={prompt?.kind === 'delete'}
        onOpenChange={(o) => !o && setPrompt(null)}
        title={prompt?.kind === 'delete' ? `Delete "${prompt.title}"?` : ''}
        description={prompt?.kind === 'delete' ? `${prompt.detail} This can't be undone.` : ''}
        confirmLabel={prompt?.kind === 'delete' ? `Delete ${prompt.target}` : 'Delete'}
        onConfirm={() => {
          if (prompt?.kind !== 'delete') return;
          const path = { book: '/books', chapter: '/chapters', scene: '/scenes' }[prompt.target];
          void run(() => del(`${path}/${prompt.id}`)).then(() => {
            if (prompt.target === 'scene' && prompt.id === sceneId) openScene(null);
            setPrompt(null);
          });
        }}
      />
    </nav>
  );
}

function swap(ids: string[], i: number, j: number) {
  const out = [...ids];
  [out[i], out[j]] = [out[j]!, out[i]!];
  return out;
}

function Row({
  depth,
  label,
  display,
  meta,
  active,
  leading,
  expanded,
  onToggle,
  onClick,
  menu,
  trailing,
  className,
  draggable,
  onDragStart,
  onDragOver,
  onDrop,
  dropActive,
}: {
  depth: 0 | 1 | 2;
  /** Accessible name; also shown unless `display` is given. */
  label: string;
  display?: ReactNode;
  meta?: string;
  active?: boolean;
  leading?: ReactNode;
  expanded?: boolean;
  onToggle?: () => void;
  onClick?: () => void;
  menu?: ReactNode;
  /** Always shown at the end of the row, before the options button. */
  trailing?: ReactNode;
  className?: string;
  draggable?: boolean;
  onDragStart?: (e: DragEvent) => void;
  onDragOver?: (e: DragEvent) => void;
  onDrop?: (e: DragEvent) => void;
  dropActive?: boolean;
}) {
  // The options button shows on hover; while its menu is open it must stay on screen, or the
  // menu loses its anchor and jumps to the window's corner.
  const [menuOpen, setMenuOpen] = useState(false);
  return (
    <div
      draggable={draggable}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDrop={onDrop}
      className={cn(
        'group relative mx-1.5 flex h-8 items-center gap-1.5 rounded-control pr-1 touch:h-[var(--wb-touch-target)]',
        active ? 'bg-accent-soft text-ink' : 'hover:bg-bg',
        dropActive && 'shadow-[inset_0_2px_0_var(--wb-accent)]',
      )}
      style={{ paddingLeft: `${0.5 + depth * 0.75}rem` }}
    >
      {onToggle ? (
        <button
          type="button"
          onClick={onToggle}
          aria-label={expanded ? `Collapse ${label}` : `Expand ${label}`}
          className="tap-slop text-muted hover:text-ink"
        >
          <ChevronRight className={cn('size-3.5 transition-transform', expanded && 'rotate-90')} />
        </button>
      ) : depth === 2 ? (
        <span className="w-1" />
      ) : null}
      {leading}
      <button
        type="button"
        onClick={onClick ?? onToggle}
        aria-current={active ? 'true' : undefined}
        aria-label={display ? label : undefined}
        className={cn('min-w-0 flex-1 truncate text-left', active && 'font-medium', className)}
      >
        {display ?? label}
      </button>
      {meta && (
        <span
          className={cn('text-xs text-muted tabular-nums group-hover:hidden', menuOpen && 'hidden')}
        >
          {meta}
        </span>
      )}
      {trailing}
      {menu && (
        <span
          className={
            menuOpen ? 'block' : 'hidden group-focus-within:block group-hover:block touch:block'
          }
        >
          <Menu
            align="end"
            onOpenChange={setMenuOpen}
            trigger={
              <Button variant="quiet" size="icon-sm" aria-label={`Options for ${label}`}>
                <MoreHorizontal className="size-4" />
              </Button>
            }
          >
            {menu}
          </Menu>
        </span>
      )}
    </div>
  );
}

/** "Chapter 3 · The Race": the app's number, muted, then the writer's own title. */
function PartLabel({
  number,
  title,
  fallback = '',
}: {
  number: string | null;
  title: string;
  fallback?: string;
}) {
  if (!number) return <>{title || fallback}</>;
  return (
    <>
      <span className={title ? 'text-muted' : undefined}>{number}</span>
      {title && <span> · {title}</span>}
    </>
  );
}

function RenamePrompt({
  prompt,
  onClose,
  onSave,
}: {
  prompt: { target: 'book' | 'chapter' | 'scene'; title: string; numbered?: boolean } | null;
  onClose: () => void;
  onSave: (title: string, numbered?: boolean) => void;
}) {
  const [title, setTitle] = useState('');
  const [numbered, setNumbered] = useState(true);
  /** Once the writer ticks or unticks the box, stop guessing from the title. */
  const [numberedTouched, setNumberedTouched] = useState(false);
  const [shownFor, setShownFor] = useState<typeof prompt>(null);
  if (prompt !== shownFor) {
    setShownFor(prompt);
    setTitle(prompt?.title ?? '');
    setNumbered(prompt?.numbered ?? true);
    setNumberedTouched(false);
  }
  const target = prompt?.target ?? 'book';
  // Books need a name; chapters and scenes are numbered, so a title is optional.
  const canSave = target !== 'book' || !!title.trim();
  const save = () => canSave && onSave(cleanTitle(title.trim()), numbered);
  return (
    <Dialog
      open={!!prompt}
      onOpenChange={(o) => !o && onClose()}
      title={`Rename ${target}`}
      width="w-[26rem]"
      footer={
        <>
          <Button variant="quiet" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={!canSave} onClick={save}>
            Rename
          </Button>
        </>
      }
    >
      <FieldRow
        label="Title"
        help={
          target === 'book'
            ? undefined
            : `Just the name, like “The Race”. The ${target} number is added for you and follows its place in the book.`
        }
      >
        {(id) => (
          <Input
            id={id}
            value={title}
            autoFocus
            placeholder={target === 'book' ? '' : 'Optional'}
            onChange={(e) => {
              setTitle(e.target.value);
              if (target === 'chapter' && !numberedTouched)
                setNumbered(!usuallyUnnumbered(e.target.value));
            }}
            onKeyDown={(e) => e.key === 'Enter' && save()}
          />
        )}
      </FieldRow>
      {target === 'chapter' && (
        <label className="mt-3 flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={numbered}
            onChange={(e) => {
              setNumbered(e.target.checked);
              setNumberedTouched(true);
            }}
          />
          Number this chapter (turn off for a prologue, interlude or epilogue)
        </label>
      )}
    </Dialog>
  );
}
