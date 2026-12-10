import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowRight, ImagePlus, MoreHorizontal, Plus } from 'lucide-react';
import { cleanTitle, currentDraftNumber, type BinderBook } from '@wb/core/shared';
import { assetUrl, post } from '@/lib/api';
import { keys, useBinder, useDrafts } from '@/lib/queries';
import { useUi } from '@/app/store';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import {
  ContextMenu,
  ContextMenuItem,
  ContextMenuSeparator,
  Menu,
  MenuItem,
} from '@/components/ui/Menu';
import { toastError } from '@/components/ui/Toast';
import { BookDetailsDialog } from '@/features/export/BookDetailsDialog';
import { ExportBookDialog } from '@/features/export/ExportBookDialog';
import { useManuscriptLabels } from './labels';

const bookWords = (b: BinderBook) =>
  b.chapters.reduce((n, c) => n + c.scenes.reduce((m, s) => m + s.wordCount, 0), 0);

/**
 * The Manuscript area's landing page: every book in the world as its cover, and a way back
 * into the scene you were writing.
 */
export function Bookshelf() {
  const qc = useQueryClient();
  const binder = useBinder();
  const { sceneId, lastScenes, openScene } = useUi();
  const labels = useManuscriptLabels();
  const [detailsFor, setDetailsFor] = useState<string | null>(null);
  const [exporting, setExporting] = useState<BinderBook | null>(null);
  const books = binder.data ?? [];

  /** Carry on in the scene last open in this book, or start at its first scene. */
  const openBook = async (book: BinderBook) => {
    const scenes = book.chapters.flatMap((c) => c.scenes);
    const last = lastScenes[book.id];
    const target = scenes.find((s) => s.id === last) ?? scenes[0];
    if (target) return openScene(target.id);
    try {
      // A book with nothing in it yet gets its first chapter and scene.
      const chapter = book.chapters[0]
        ? book.chapters[0]
        : await post<{ id: string }>('/chapters', { bookId: book.id, title: '' });
      const scene = await post<{ id: string }>('/scenes', { chapterId: chapter.id, title: '' });
      await qc.invalidateQueries({ queryKey: keys.binder });
      openScene(scene.id);
    } catch (e) {
      toastError(e);
    }
  };

  const addBook = async () => {
    try {
      const book = await post<{ id: string }>('/books', { title: `Book ${books.length + 1}` });
      const chapter = await post<{ id: string }>('/chapters', { bookId: book.id, title: '' });
      const scene = await post<{ id: string }>('/scenes', { chapterId: chapter.id, title: '' });
      await qc.invalidateQueries({ queryKey: keys.binder });
      openScene(scene.id);
    } catch (e) {
      toastError(e);
    }
  };

  if (binder.isPending) return <div className="h-full" aria-busy="true" />;

  const lastBook = books.find((b) =>
    b.chapters.some((c) => c.scenes.some((s) => s.id === sceneId)),
  );

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-6xl px-4 sm:px-10 py-10">
        <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-heading text-2xl sm:text-display font-medium tracking-tight">
              Books
            </h1>
            <p className="mt-1 text-sm text-muted">
              {books.length === 1 ? 'One book' : `${books.length} books`} in this world.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {lastBook && sceneId && (
              <Button onClick={() => openScene(sceneId)} className="max-w-full min-w-0">
                Continue writing
                <span className="min-w-0 truncate font-normal opacity-80 max-sm:hidden">
                  · {lastBook.title}, {labels.scene.get(sceneId) ?? 'last scene'}
                </span>
                <ArrowRight className="size-4" />
              </Button>
            )}
            <Button variant="secondary" onClick={() => void addBook()}>
              <Plus className="size-4" />
              New book
            </Button>
          </div>
        </header>

        {books.length === 0 ? (
          <EmptyState title="No books yet">Start one with New book.</EmptyState>
        ) : (
          <ul
            aria-label="Books"
            className="grid grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-x-8 gap-y-10"
          >
            {books.map((book) => (
              <li key={book.id}>
                <BookCard
                  book={book}
                  onOpen={() => void openBook(book)}
                  onDetails={() => setDetailsFor(book.id)}
                  onExport={() => setExporting(book)}
                />
              </li>
            ))}
          </ul>
        )}
      </div>

      {detailsFor && (
        <BookDetailsDialog
          bookId={detailsFor}
          open
          onOpenChange={(o) => !o && setDetailsFor(null)}
        />
      )}
      {exporting && (
        <ExportBookDialog book={exporting} open onOpenChange={(o) => !o && setExporting(null)} />
      )}
    </div>
  );
}

function BookCard({
  book,
  onOpen,
  onDetails,
  onExport,
}: {
  book: BinderBook;
  onOpen: () => void;
  onDetails: () => void;
  onExport: () => void;
}) {
  const drafts = useDrafts(book.id).data ?? [];
  const cover = assetUrl(book.details.cover);
  const author = book.details.author.trim();
  const words = bookWords(book);
  const subtitle = book.details.subtitle.trim();

  const menu = (
    <>
      <MenuItem onSelect={onOpen}>Open</MenuItem>
      <MenuItem onSelect={onDetails}>{cover ? 'Change cover…' : 'Add a cover…'}</MenuItem>
      <MenuItem onSelect={onExport}>Export book…</MenuItem>
    </>
  );

  return (
    <ContextMenu
      menu={
        <>
          <ContextMenuItem onSelect={onOpen}>Open</ContextMenuItem>
          <ContextMenuSeparator />
          <ContextMenuItem onSelect={onDetails}>
            {cover ? 'Change cover…' : 'Add a cover…'}
          </ContextMenuItem>
          <ContextMenuItem onSelect={onExport}>Export book…</ContextMenuItem>
        </>
      }
    >
      <div className="group relative">
        <button
          type="button"
          onClick={onOpen}
          aria-label={`Open ${book.title}`}
          className="block aspect-[2/3] w-full overflow-hidden rounded-card border bg-surface shadow-pop transition-transform hover:-translate-y-0.5 focus-visible:-translate-y-0.5"
        >
          {cover ? (
            <img src={cover} alt="" className="size-full object-cover" />
          ) : (
            // No cover yet: a plain typeset one, so the shelf still reads as books.
            <span className="flex size-full flex-col items-center justify-between border-[6px] border-double border-line px-4 py-5 sm:py-8 text-center">
              <span className="font-ui text-xs tracking-[0.2em] text-muted uppercase">
                {book.details.seriesName.trim() || ' '}
              </span>
              <span>
                <span className="block font-heading text-xl leading-tight font-medium">
                  {cleanTitle(book.title) || 'Untitled'}
                </span>
                {subtitle && (
                  <span className="mt-2 block font-heading text-sm text-muted italic">
                    {subtitle}
                  </span>
                )}
              </span>
              <span className="font-ui text-xs tracking-[0.15em] text-muted uppercase">
                {author || ' '}
              </span>
            </span>
          )}
        </button>
        {!cover && (
          <button
            type="button"
            onClick={onDetails}
            className="absolute right-2 bottom-2 hidden items-center gap-1 rounded-control border bg-raised px-2 py-1 text-xs text-muted shadow-pop group-hover:flex hover:text-ink touch:flex"
          >
            <ImagePlus className="size-3.5" />
            Add cover
          </button>
        )}
        <div className="mt-2.5 flex items-start gap-1">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium" title={book.title}>
              {book.title}
            </p>
            <p className="text-xs text-muted">
              {words.toLocaleString()} words · Draft {currentDraftNumber(drafts)}
            </p>
          </div>
          <Menu
            align="end"
            trigger={
              <Button variant="quiet" size="icon-sm" aria-label={`Options for ${book.title}`}>
                <MoreHorizontal className="size-4" />
              </Button>
            }
          >
            {menu}
          </Menu>
        </div>
      </div>
    </ContextMenu>
  );
}
