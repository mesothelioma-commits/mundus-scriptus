import { useMemo, useState } from 'react';
import { Star, Trash2 } from 'lucide-react';
import {
  chapterNumbers,
  chapterNumberText,
  cleanTitle,
  docToHtml,
  isEmptyDoc,
  sortDrafts,
  type BookDraft,
  type BookDraftFull,
  type DraftChapter,
} from '@wb/core/shared';
import { draftsApi, useBinder, useDraft, useDraftMutation, useDrafts } from '@/lib/queries';
import { cn } from '@/lib/cn';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog, Dialog } from '@/components/ui/Dialog';
import { Input, Textarea } from '@/components/ui/Field';
import { toastError } from '@/components/ui/Toast';
import { useRestoreFromDraft } from './openScene';

const when = (iso: string) =>
  new Date(iso).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });

type Copying = { kind: 'scene' | 'chapter'; id: string; label: string; exists: boolean } | null;

/**
 * Saved drafts of one book: read them, rename or delete them, and copy a scene or chapter
 * back into the current draft. Opened with a scene, it shows how that scene read in each draft.
 */
export function DraftsDialog({
  bookId,
  sceneId: initialScene,
  open,
  onOpenChange,
}: {
  bookId: string;
  sceneId?: string | null;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const list = useDrafts(bookId).data;
  const drafts = useMemo(() => sortDrafts(list ?? []), [list]);
  const [picked, setPicked] = useState<string | null>(null);
  const [sceneOnly, setSceneOnly] = useState<string | null>(initialScene ?? null);
  const selectedId = picked && drafts.some((d) => d.id === picked) ? picked : drafts[0]?.id;
  const draft = useDraft(selectedId ?? null);

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Drafts"
      description="Saved copies of this book. They never change; you only ever write in the current draft."
      width="w-[64rem]"
    >
      {drafts.length === 0 ? (
        <p className="py-5 sm:py-8 text-center text-sm text-muted">
          No saved drafts yet. Use the Draft button beside the book’s title to save one.
        </p>
      ) : (
        <div className="grid h-[65vh] grid-cols-[15rem_1fr] gap-4">
          <ul className="min-h-0 space-y-1 overflow-y-auto pr-1" aria-label="Saved drafts">
            {drafts.map((d) => (
              <li key={d.id}>
                <button
                  type="button"
                  onClick={() => setPicked(d.id)}
                  aria-current={d.id === selectedId ? 'true' : undefined}
                  className={cn(
                    'w-full rounded-card border p-2.5 text-left text-sm',
                    d.id === selectedId
                      ? 'border-accent bg-accent-soft'
                      : 'bg-surface hover:border-line-strong',
                  )}
                >
                  <span className="flex items-center gap-1.5 font-medium">
                    {d.kind === 'final' && <Star className="size-3.5 shrink-0 fill-current" />}
                    <span className="truncate" title={d.name}>
                      {d.name}
                    </span>
                  </span>
                  <span className="block text-xs text-muted">
                    {d.kind === 'backup' && 'Automatic copy · '}
                    {when(d.createdAt)} · {d.wordCount.toLocaleString()} words
                  </span>
                  {d.note && (
                    <span className="mt-1 line-clamp-2 block text-xs text-muted">{d.note}</span>
                  )}
                </button>
              </li>
            ))}
          </ul>
          <div className="min-h-0 overflow-y-auto pr-1">
            {draft.data ? (
              <DraftReader
                key={draft.data.id}
                draft={draft.data}
                meta={drafts.find((d) => d.id === draft.data.id)}
                sceneOnly={sceneOnly}
                onShowAll={() => setSceneOnly(null)}
              />
            ) : (
              <div aria-busy="true" />
            )}
          </div>
        </div>
      )}
    </Dialog>
  );
}

function DraftReader({
  draft,
  meta,
  sceneOnly,
  onShowAll,
}: {
  draft: BookDraftFull;
  meta?: BookDraft;
  sceneOnly: string | null;
  onShowAll: () => void;
}) {
  const binder = useBinder().data ?? [];
  const current = binder.find((b) => b.id === draft.bookId);
  const currentWords = new Map(
    current?.chapters.flatMap((c) => c.scenes.map((s) => [s.id, s.wordCount] as const)) ?? [],
  );
  const currentChapters = new Set(current?.chapters.map((c) => c.id));
  const update = useDraftMutation(draftsApi.update);
  const remove = useDraftMutation(draftsApi.remove);
  const restore = useRestoreFromDraft();
  const [name, setName] = useState(meta?.name ?? draft.name);
  const [note, setNote] = useState(meta?.note ?? draft.note);
  const [deleting, setDeleting] = useState(false);
  const [copying, setCopying] = useState<Copying>(null);
  const kind = meta?.kind ?? draft.kind;

  const numbers = chapterNumbers(draft.snapshot.chapters);
  const chapterLabel = (c: DraftChapter) => {
    const num = chapterNumberText(numbers.get(c.id) ?? null, 'digits');
    const title = cleanTitle(c.title);
    return num && title ? `${num} · ${title}` : num || title || 'Untitled chapter';
  };
  const chapters = sceneOnly
    ? draft.snapshot.chapters
        .map((c) => ({ ...c, scenes: c.scenes.filter((s) => s.id === sceneOnly) }))
        .filter((c) => c.scenes.length)
    : draft.snapshot.chapters;

  const save = (input: { name?: string; note?: string; kind?: 'draft' | 'final' }) =>
    update.mutate({ id: draft.id, ...input }, { onError: toastError });

  return (
    <div>
      <div className="mb-4 rounded-card border bg-surface p-3">
        <div className="flex items-center gap-2">
          <Input
            aria-label="Draft name"
            value={name}
            maxLength={120}
            onChange={(e) => setName(e.target.value)}
            onBlur={() => name.trim() && name.trim() !== meta?.name && save({ name: name.trim() })}
            className="font-heading text-lg"
          />
          <Button
            variant="secondary"
            size="sm"
            onClick={() => save({ kind: kind === 'final' ? 'draft' : 'final' })}
          >
            <Star className={cn('size-3.5', kind === 'final' && 'fill-current')} />
            {kind === 'final' ? 'Final version' : 'Mark as final'}
          </Button>
          <Button
            variant="quiet"
            size="icon-sm"
            aria-label="Delete this draft"
            title="Delete this draft"
            onClick={() => setDeleting(true)}
          >
            <Trash2 className="size-3.5" />
          </Button>
        </div>
        <Textarea
          aria-label="Draft note"
          placeholder="A note about this version"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          onBlur={() => note !== meta?.note && save({ note })}
          className="mt-2 text-sm"
        />
        <p className="mt-1.5 text-xs text-muted">
          Saved {when(draft.createdAt)} · {draft.wordCount.toLocaleString()} words
        </p>
      </div>

      {sceneOnly && (
        <p className="mb-3 flex items-center gap-2 text-sm text-muted">
          Showing one scene as it read in this draft.
          <button type="button" className="text-accent hover:underline" onClick={onShowAll}>
            Show the whole draft
          </button>
        </p>
      )}
      {chapters.length === 0 && (
        <p className="py-6 text-center text-sm text-muted">
          {sceneOnly ? 'This scene wasn’t written yet in this draft.' : 'This draft is empty.'}
        </p>
      )}

      {chapters.map((c) => (
        <section key={c.id} className="mb-6">
          <div className="mb-2 flex items-center gap-2 border-b pb-1.5">
            <h3 className="font-heading text-lg font-medium">{chapterLabel(c)}</h3>
            {!currentChapters.has(c.id) && (
              <span className="text-xs text-muted">Not in the current draft</span>
            )}
            {!sceneOnly && (
              <Button
                variant="quiet"
                size="sm"
                className="ml-auto"
                onClick={() =>
                  setCopying({
                    kind: 'chapter',
                    id: c.id,
                    label: chapterLabel(c),
                    exists: currentChapters.has(c.id),
                  })
                }
              >
                Copy chapter into current draft
              </Button>
            )}
          </div>
          {c.scenes.map((s, si) => {
            const now = currentWords.get(s.id);
            const label = cleanTitle(s.title) || `Scene ${si + 1}`;
            return (
              <article key={s.id} className="mb-4" aria-label={`${chapterLabel(c)}, ${label}`}>
                <div className="mb-1 flex items-center gap-2 text-sm">
                  <span className="font-medium">{label}</span>
                  <span className="text-xs text-muted">
                    {s.wordCount.toLocaleString()} words
                    {now === undefined
                      ? ' · not in the current draft'
                      : now !== s.wordCount
                        ? ` · ${now.toLocaleString()} now`
                        : ''}
                  </span>
                  <Button
                    variant="quiet"
                    size="sm"
                    className="ml-auto"
                    onClick={() =>
                      setCopying({ kind: 'scene', id: s.id, label, exists: now !== undefined })
                    }
                  >
                    Copy scene into current draft
                  </Button>
                </div>
                {isEmptyDoc(s.content) ? (
                  <p className="text-sm text-muted italic">Empty</p>
                ) : (
                  <div
                    className="prose-manuscript rounded-card border bg-surface px-5 py-4"
                    // docToHtml escapes all text: this is the app's own document format.
                    dangerouslySetInnerHTML={{ __html: docToHtml(s.content) }}
                  />
                )}
              </article>
            );
          })}
        </section>
      ))}

      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title={`Delete “${meta?.name ?? draft.name}”?`}
        description="This saved copy is deleted. Your current draft isn’t affected."
        confirmLabel="Delete draft"
        pending={remove.isPending}
        onConfirm={() =>
          remove.mutate(draft.id, { onSuccess: () => setDeleting(false), onError: toastError })
        }
      />
      <ConfirmDialog
        open={!!copying}
        onOpenChange={(o) => !o && setCopying(null)}
        title={`Copy “${copying?.label ?? ''}” into the current draft?`}
        description={
          copying?.exists
            ? `Its text in the current draft is replaced with this version${copying.kind === 'chapter' ? ', scene for scene' : ''}. Your current text is saved as a draft first, so nothing is lost.`
            : 'It’s brought back into the current draft where it used to be. Your current text is saved as a draft first.'
        }
        confirmLabel="Copy into current draft"
        onConfirm={() => {
          const c = copying;
          setCopying(null);
          if (c)
            void restore(draft.id, c.kind === 'scene' ? { sceneId: c.id } : { chapterId: c.id });
        }}
      />
    </div>
  );
}
