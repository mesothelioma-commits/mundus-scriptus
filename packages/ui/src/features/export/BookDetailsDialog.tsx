import { useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ImagePlus, X } from 'lucide-react';
import { DEFAULT_RIGHTS, type BookDetails } from '@wb/core/shared';
import { assetUrl, patch, uploadImage } from '@/lib/api';
import { keys, useBinder } from '@/lib/queries';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { FieldRow, Input, Textarea } from '@/components/ui/Field';
import { Segmented } from '@/components/ui/Segmented';
import { toast, toastError } from '@/components/ui/Toast';

type Tab = 'title' | 'copyright' | 'extras' | 'submission';

const thisMonth = () => new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

/**
 * Everything a finished book carries besides the story: the title page, the copyright page,
 * dedication and epigraph, back matter, and the contact details a submission needs.
 * Exports read these; nothing here changes the manuscript.
 */
export function BookDetailsDialog({
  bookId,
  open,
  onOpenChange,
  initialTab = 'title',
}: {
  bookId: string;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  initialTab?: Tab;
}) {
  const qc = useQueryClient();
  const book = useBinder().data?.find((b) => b.id === bookId);
  const [tab, setTab] = useState<Tab>(initialTab);
  const [draft, setDraft] = useState<BookDetails | null>(null);
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);

  // Start from the stored details the first time the book is known.
  if (book && !draft) {
    setDraft(book.details);
    setTitle(book.title);
  }
  if (!book || !draft) return null;

  const set = <K extends keyof BookDetails>(key: K, value: BookDetails[K]) =>
    setDraft((d) => (d ? { ...d, [key]: value } : d));
  const text = (key: keyof BookDetails) => ({
    value: String(draft[key] ?? ''),
    onChange: (e: { target: { value: string } }) => set(key, e.target.value as never),
  });

  const save = async () => {
    setBusy(true);
    try {
      // Send only what changed, so another window's edits to other fields survive.
      const changed = Object.fromEntries(
        Object.entries(draft).filter(
          ([k, v]) => JSON.stringify(v) !== JSON.stringify(book.details[k as keyof BookDetails]),
        ),
      );
      await patch(`/books/${book.id}`, {
        details: changed,
        ...(title.trim() && title.trim() !== book.title ? { title: title.trim() } : {}),
      });
      await qc.invalidateQueries({ queryKey: keys.binder });
      toast('Book details saved');
      onOpenChange(false);
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  };

  const pickCover = async (file: File | undefined) => {
    if (!file) return;
    try {
      set('cover', await uploadImage(file, 2400, 'image/jpeg'));
    } catch (e) {
      toastError(e);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Book details: ${book.title}`}
      description="What goes on the title and copyright pages, and around the story, when you export."
      width="w-[40rem]"
      footer={
        <>
          <Button variant="quiet" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button disabled={busy || !title.trim()} onClick={save}>
            {busy ? 'Saving…' : 'Save details'}
          </Button>
        </>
      }
    >
      <Segmented<Tab>
        label="Section"
        value={tab}
        onChange={setTab}
        options={[
          { value: 'title', label: 'Title page' },
          { value: 'copyright', label: 'Copyright' },
          { value: 'extras', label: 'Front and back' },
          { value: 'submission', label: 'Submission' },
        ]}
        className="mb-4"
      />

      {tab === 'title' && (
        <Grid>
          <FieldRow label="Title" className="col-span-2">
            {(id) => <Input id={id} value={title} onChange={(e) => setTitle(e.target.value)} />}
          </FieldRow>
          <FieldRow label="Subtitle" className="col-span-2">
            {(id) => <Input id={id} {...text('subtitle')} placeholder="Optional" />}
          </FieldRow>
          <FieldRow label="Author" className="col-span-2" help="Your name or pen name, as printed.">
            {(id) => <Input id={id} {...text('author')} />}
          </FieldRow>
          <FieldRow label="Series">
            {(id) => <Input id={id} {...text('seriesName')} placeholder="Optional" />}
          </FieldRow>
          <FieldRow label="Book number in series">
            {(id) => <Input id={id} {...text('seriesNumber')} placeholder="e.g. 2" />}
          </FieldRow>
          <div className="col-span-2">
            <span className="mb-1.5 block text-sm font-medium">Cover image</span>
            <div className="flex items-start gap-3">
              {draft.cover ? (
                <div className="relative">
                  <img
                    src={assetUrl(draft.cover) ?? ''}
                    alt="Book cover"
                    className="h-36 rounded-control border object-cover"
                  />
                  <Button
                    variant="quiet"
                    size="icon-sm"
                    aria-label="Remove cover"
                    className="absolute top-1 right-1 bg-raised"
                    onClick={() => set('cover', null)}
                  >
                    <X className="size-4" />
                  </Button>
                </div>
              ) : null}
              <label className="flex h-9 cursor-pointer items-center gap-2 rounded-control border bg-surface px-3 text-sm hover:border-line-strong">
                <ImagePlus className="size-4" />
                {draft.cover ? 'Replace cover' : 'Add a cover'}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="sr-only"
                  onChange={(e) => void pickCover(e.target.files?.[0])}
                />
              </label>
              <p className="max-w-[16rem] text-xs text-muted">
                The first page of every exported book, and the book’s card on the Manuscript shelf.
                Stores and e-readers prefer 1600 × 2560 pixels.
              </p>
            </div>
          </div>
        </Grid>
      )}

      {tab === 'copyright' && (
        <Grid>
          <FieldRow label="Copyright year">
            {(id) => (
              <Input
                id={id}
                {...text('copyrightYear')}
                placeholder={String(new Date().getFullYear())}
              />
            )}
          </FieldRow>
          <FieldRow label="Copyright holder">
            {(id) => (
              <Input
                id={id}
                {...text('copyrightHolder')}
                placeholder={draft.author || 'The author'}
              />
            )}
          </FieldRow>
          <FieldRow label="Edition">
            {(id) => <Input id={id} {...text('edition')} placeholder="First edition" />}
          </FieldRow>
          <FieldRow label="Publication date">
            {(id) => <Input id={id} {...text('publicationDate')} placeholder={thisMonth()} />}
          </FieldRow>
          <FieldRow label="ISBN (print)">
            {(id) => <Input id={id} {...text('isbn')} placeholder="Optional" />}
          </FieldRow>
          <FieldRow label="ISBN (ebook)">
            {(id) => <Input id={id} {...text('ebookIsbn')} placeholder="Optional" />}
          </FieldRow>
          <FieldRow label="Publisher or imprint" className="col-span-2">
            {(id) => <Input id={id} {...text('publisher')} placeholder="Optional" />}
          </FieldRow>
          <FieldRow
            label="Rights statement"
            className="col-span-2"
            help={
              draft.rights !== DEFAULT_RIGHTS ? (
                <button
                  type="button"
                  className="underline hover:text-ink"
                  onClick={() => set('rights', DEFAULT_RIGHTS)}
                >
                  Use the standard wording
                </button>
              ) : undefined
            }
          >
            {(id) => <Textarea id={id} {...text('rights')} />}
          </FieldRow>
          <label className="col-span-2 flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              className="mt-1"
              checked={draft.disclaimer}
              onChange={(e) => set('disclaimer', e.target.checked)}
            />
            <span>
              Include the fiction disclaimer
              <span className="block text-xs text-muted">
                “This is a work of fiction. Names, characters, places, and incidents…”
              </span>
            </span>
          </label>
          <FieldRow
            label="Credits"
            className="col-span-2"
            help="One per line, printed on the copyright page."
          >
            {(id) => (
              <Textarea
                id={id}
                {...text('credits')}
                placeholder={'Cover design by …\nEdited by …'}
              />
            )}
          </FieldRow>
        </Grid>
      )}

      {tab === 'extras' && (
        <Grid>
          <FieldRow label="Dedication" className="col-span-2">
            {(id) => <Textarea id={id} {...text('dedication')} placeholder="For …" />}
          </FieldRow>
          <FieldRow label="Epigraph" className="col-span-2" help="A quotation before the story.">
            {(id) => <Textarea id={id} {...text('epigraph')} />}
          </FieldRow>
          <FieldRow label="Epigraph source" className="col-span-2">
            {(id) => <Input id={id} {...text('epigraphSource')} placeholder="Who said it" />}
          </FieldRow>
          <FieldRow label="Acknowledgments" className="col-span-2">
            {(id) => <Textarea id={id} {...text('acknowledgments')} />}
          </FieldRow>
          <FieldRow label="About the author" className="col-span-2">
            {(id) => <Textarea id={id} {...text('aboutAuthor')} />}
          </FieldRow>
          <FieldRow label="Also by the author" className="col-span-2" help="One title per line.">
            {(id) => <Textarea id={id} {...text('alsoBy')} />}
          </FieldRow>
          <p className="col-span-2 text-xs text-muted">
            Anything left empty is left out of the book.
          </p>
        </Grid>
      )}

      {tab === 'submission' && (
        <Grid>
          <p className="col-span-2 text-sm text-muted">
            For the first page of a Standard manuscript export (Word), the format agents and editors
            ask for. Never printed in the book itself.
          </p>
          <FieldRow
            label="Legal name"
            className="col-span-2"
            help="If different from the author name."
          >
            {(id) => <Input id={id} {...text('legalName')} />}
          </FieldRow>
          <FieldRow label="Mailing address" className="col-span-2">
            {(id) => <Textarea id={id} {...text('address')} />}
          </FieldRow>
          <FieldRow label="Phone">{(id) => <Input id={id} {...text('phone')} />}</FieldRow>
          <FieldRow label="Email">
            {(id) => <Input id={id} type="email" {...text('email')} />}
          </FieldRow>
        </Grid>
      )}
    </Dialog>
  );
}

function Grid({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-2 gap-x-3 gap-y-4">{children}</div>;
}
