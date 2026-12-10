import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { BinderBook, Book } from '@wb/core/shared';
import { desktop, downloadFile, patch } from '@/lib/api';
import { keys, useBinder } from '@/lib/queries';
import { cn } from '@/lib/cn';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { FieldRow, Input, Select } from '@/components/ui/Field';
import { Segmented } from '@/components/ui/Segmented';
import { toast, toastError } from '@/components/ui/Toast';
import { BookDetailsDialog } from './BookDetailsDialog';
import { PAGE_SIZES } from './PrintPage';
import { VersionPicker, versionParams, type VersionChoice } from './VersionPicker';

type Format = 'epub' | 'pdf' | 'docx';
type NumberStyle = 'words' | 'digits' | 'bare-words' | 'bare-digits' | 'none';
type Opening = 'small-caps' | 'drop-cap' | 'plain';

const NUMBER_STYLES: { value: NumberStyle; label: string }[] = [
  { value: 'words', label: 'Chapter One · Title' },
  { value: 'digits', label: 'Chapter 1 · Title' },
  { value: 'bare-words', label: 'One · Title' },
  { value: 'bare-digits', label: '1 · Title' },
  { value: 'none', label: 'Title only' },
];

const WORD_SIZES = {
  '6x9': '6 × 9 in (trade paperback)',
  '5.5x8.5': '5.5 × 8.5 in (digest)',
  '5x8': '5 × 8 in',
  a5: 'A5',
  letter: 'US Letter',
  a4: 'A4',
} as const;
const WORD_FONTS = ['Garamond', 'Georgia', 'Palatino Linotype', 'Times New Roman'] as const;

/** Export one book as an EPUB e-book, a print-ready PDF or a Word document. */
export function ExportBookDialog({
  book: initial,
  open,
  onOpenChange,
}: {
  book: BinderBook;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const qc = useQueryClient();
  // Read the live book so edits made in Book details show here straight away.
  const book = useBinder().data?.find((b) => b.id === initial.id) ?? initial;
  const d = book.details;
  const [format, setFormat] = useState<Format>('epub');
  const [author, setAuthor] = useState(d.author);
  const [numbers, setNumbers] = useState<NumberStyle>('words');
  const [contents, setContents] = useState(true);
  const [cover, setCover] = useState(true);
  const [opening, setOpening] = useState<Opening>('small-caps');
  // PDF
  const [size, setSize] = useState('6x9');
  const [margin, setMargin] = useState('18');
  const [font, setFont] = useState('11');
  const [pageNumbers, setPageNumbers] = useState(true);
  const [runningHeads, setRunningHeads] = useState(true);
  const [recto, setRecto] = useState(false);
  // Word
  const [wordLayout, setWordLayout] = useState<'manuscript' | 'book'>('manuscript');
  const [msFont, setMsFont] = useState<'Times New Roman' | 'Courier New'>('Times New Roman');
  const [msPaper, setMsPaper] = useState<'letter' | 'a4'>('letter');
  const [wordSize, setWordSize] = useState<keyof typeof WORD_SIZES>('6x9');
  const [wordFont, setWordFont] = useState<(typeof WORD_FONTS)[number]>('Garamond');
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [choice, setChoice] = useState<VersionChoice>({ version: 'current', mix: {} });
  const [busy, setBusy] = useState(false);
  // The app prints PDFs itself; a browser on another device uses its own print dialog.
  const canPdf = true;
  const manuscript = format === 'docx' && wordLayout === 'manuscript';

  const run = async () => {
    setBusy(true);
    // Browsers only allow opening a tab straight from the click, before anything is awaited.
    const printTab = format === 'pdf' && !desktop ? window.open('', '_blank') : null;
    try {
      // The author belongs to the book: keep it with the book's details.
      if (author.trim() !== d.author) {
        await patch(`/books/${book.id}`, { details: { author: author.trim() } });
        await qc.invalidateQueries({ queryKey: keys.binder });
      }
      const common = {
        numbers,
        contents: contents ? 'on' : 'off',
        cover: cover ? 'on' : 'off',
        ...versionParams(choice),
      };
      if (format === 'epub') {
        const q = new URLSearchParams({ ...common, opening });
        await downloadFile(`/export/books/${book.id}/epub?${q.toString()}`, `${book.title}.epub`);
        onOpenChange(false);
      } else if (format === 'docx') {
        const q = new URLSearchParams({
          ...common,
          layout: wordLayout,
          size: wordLayout === 'manuscript' ? msPaper : wordSize,
          ...(wordLayout === 'manuscript'
            ? { msFont }
            : {
                font: wordFont,
                opening: opening === 'plain' ? 'plain' : 'small-caps',
                recto: recto ? 'on' : 'off',
              }),
        });
        await downloadFile(`/export/books/${book.id}/docx?${q.toString()}`, `${book.title}.docx`);
        onOpenChange(false);
      } else {
        const query = new URLSearchParams({
          ...common,
          size,
          margin,
          font,
          opening,
          pages: pageNumbers ? 'on' : 'off',
          heads: runningHeads ? 'on' : 'off',
          recto: recto ? 'on' : 'off',
        }).toString();
        if (!desktop) {
          const params = new URLSearchParams(query);
          params.set('book', book.id);
          params.set('browserPrint', 'on');
          if (printTab) printTab.location.href = `/print?${params.toString()}`;
          else window.location.href = `/print?${params.toString()}`;
          onOpenChange(false);
          return;
        }
        const saved = await desktop.exportPdf({ bookId: book.id, title: book.title, query });
        if (saved) {
          toast(`Saved ${saved}`);
          onOpenChange(false);
        }
      }
    } catch (e) {
      printTab?.close();
      toastError(e);
    } finally {
      setBusy(false);
    }
  };

  const included = manuscript
    ? ['title page with your contact details and word count']
    : [
        d.cover && cover ? 'cover' : null,
        'title page',
        'copyright page',
        d.dedication.trim() ? 'dedication' : null,
        d.epigraph.trim() ? 'epigraph' : null,
        contents ? 'contents' : null,
        d.acknowledgments.trim() ? 'acknowledgments' : null,
        d.aboutAuthor.trim() ? 'about the author' : null,
        d.alsoBy.trim() ? 'also by' : null,
      ].filter(Boolean);

  return (
    <>
      <Dialog
        open={open && !detailsOpen}
        onOpenChange={onOpenChange}
        title={`Export ${book.title}`}
        width="w-[36rem]"
        footer={
          <>
            <Button variant="quiet" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button disabled={busy} onClick={run}>
              {busy
                ? 'Exporting…'
                : format === 'epub'
                  ? 'Export EPUB'
                  : format === 'pdf'
                    ? 'Save PDF'
                    : 'Export Word document'}
            </Button>
          </>
        }
      >
        <fieldset>
          <legend className="mb-2 text-sm font-medium">Format</legend>
          <div className="grid grid-cols-3 gap-3">
            {(
              [
                ['epub', 'EPUB e-book', 'For e-readers, Apple Books and stores.'],
                [
                  'pdf',
                  'PDF',
                  desktop
                    ? 'Typeset for print, or to share.'
                    : 'Typeset for print. Opens the browser’s print dialog: choose Save as PDF.',
                ],
                ['docx', 'Word (.docx)', 'For agents, editors, or more editing.'],
              ] as const
            ).map(([value, label, help]) => (
              <label
                key={value}
                className={cn(
                  'cursor-pointer rounded-card border p-3',
                  format === value
                    ? 'border-accent bg-accent-soft'
                    : 'bg-surface hover:border-line-strong',
                  value === 'pdf' && !canPdf && 'pointer-events-none opacity-50',
                )}
              >
                <input
                  type="radio"
                  name="format"
                  className="sr-only"
                  checked={format === value}
                  disabled={value === 'pdf' && !canPdf}
                  onChange={() => setFormat(value)}
                />
                <div className="font-medium">{label}</div>
                <div className="text-sm text-muted">{help}</div>
              </label>
            ))}
          </div>
        </fieldset>

        {format === 'docx' && (
          <div className="mt-4">
            <Segmented
              label="Word layout"
              value={wordLayout}
              onChange={setWordLayout}
              options={[
                { value: 'manuscript', label: 'Standard manuscript' },
                { value: 'book', label: 'Book layout' },
              ]}
            />
            <p className="mt-1.5 text-xs text-muted">
              {wordLayout === 'manuscript'
                ? 'Double-spaced 12 pt, half-inch indents, your name, title and page number in the header, each chapter on a new page: the format agents and editors ask for.'
                : 'Laid out like the printed book, with its front matter, running heads and page numbers.'}
            </p>
          </div>
        )}

        <VersionPicker book={book} value={choice} onChange={setChoice} />

        <FieldRow
          label="Author name"
          className="mt-4"
          help="Saved with this book. Shown on the title and copyright pages and in the book’s details."
        >
          {(id) => (
            <Input
              id={id}
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
              placeholder="Your name or pen name"
            />
          )}
        </FieldRow>

        <div className="mt-4 grid grid-cols-2 gap-3">
          <FieldRow label="Chapter headings">
            {(id) => (
              <Select
                id={id}
                value={numbers}
                onChange={(e) => setNumbers(e.target.value as NumberStyle)}
              >
                {NUMBER_STYLES.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </Select>
            )}
          </FieldRow>
          {!manuscript && (
            <FieldRow label="First lines of a chapter">
              {(id) => (
                <Select
                  id={id}
                  value={opening}
                  onChange={(e) => setOpening(e.target.value as Opening)}
                >
                  <option value="small-caps">Small capitals</option>
                  {format !== 'docx' && <option value="drop-cap">Drop capital</option>}
                  <option value="plain">Plain</option>
                </Select>
              )}
            </FieldRow>
          )}
        </div>

        {format === 'pdf' && (
          <div className="mt-4 grid grid-cols-3 gap-3">
            <FieldRow label="Page size" className="col-span-3">
              {(id) => (
                <Select id={id} value={size} onChange={(e) => setSize(e.target.value)}>
                  {Object.entries(PAGE_SIZES).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label}
                    </option>
                  ))}
                </Select>
              )}
            </FieldRow>
            <FieldRow label="Margins (mm)">
              {(id) => (
                <Input
                  id={id}
                  type="number"
                  min={8}
                  max={40}
                  value={margin}
                  onChange={(e) => setMargin(e.target.value)}
                />
              )}
            </FieldRow>
            <FieldRow label="Text size (pt)">
              {(id) => (
                <Input
                  id={id}
                  type="number"
                  min={8}
                  max={16}
                  value={font}
                  onChange={(e) => setFont(e.target.value)}
                />
              )}
            </FieldRow>
            <div />
            <Check label="Page numbers" checked={pageNumbers} onChange={setPageNumbers} />
            <Check
              label="Author and title at the top of pages"
              checked={runningHeads}
              onChange={setRunningHeads}
            />
            <Check
              label="Chapters start on a right-hand page"
              checked={recto}
              onChange={setRecto}
            />
          </div>
        )}

        {format === 'docx' && wordLayout === 'manuscript' && (
          <div className="mt-4 grid grid-cols-2 gap-3">
            <FieldRow label="Typeface">
              {(id) => (
                <Select
                  id={id}
                  value={msFont}
                  onChange={(e) => setMsFont(e.target.value as typeof msFont)}
                >
                  <option>Times New Roman</option>
                  <option>Courier New</option>
                </Select>
              )}
            </FieldRow>
            <FieldRow label="Paper">
              {(id) => (
                <Select
                  id={id}
                  value={msPaper}
                  onChange={(e) => setMsPaper(e.target.value as typeof msPaper)}
                >
                  <option value="letter">US Letter</option>
                  <option value="a4">A4</option>
                </Select>
              )}
            </FieldRow>
          </div>
        )}

        {format === 'docx' && wordLayout === 'book' && (
          <div className="mt-4 grid grid-cols-2 gap-3">
            <FieldRow label="Trim size">
              {(id) => (
                <Select
                  id={id}
                  value={wordSize}
                  onChange={(e) => setWordSize(e.target.value as keyof typeof WORD_SIZES)}
                >
                  {Object.entries(WORD_SIZES).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </Select>
              )}
            </FieldRow>
            <FieldRow label="Typeface">
              {(id) => (
                <Select
                  id={id}
                  value={wordFont}
                  onChange={(e) => setWordFont(e.target.value as (typeof WORD_FONTS)[number])}
                >
                  {WORD_FONTS.map((f) => (
                    <option key={f}>{f}</option>
                  ))}
                </Select>
              )}
            </FieldRow>
            <Check
              label="Chapters start on a right-hand page"
              checked={recto}
              onChange={setRecto}
            />
          </div>
        )}

        {!manuscript && (
          <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2">
            {d.cover && (
              <Check label="Cover as the first page" checked={cover} onChange={setCover} />
            )}
            <Check label="Table of contents" checked={contents} onChange={setContents} />
          </div>
        )}

        <div className="mt-4 rounded-card border bg-surface p-3 text-sm">
          <p>
            <span className="font-medium">Included: </span>
            {included.join(', ')}, then every chapter.
          </p>
          <button
            type="button"
            className="mt-1 text-accent underline-offset-2 hover:underline"
            onClick={() => setDetailsOpen(true)}
          >
            {manuscript ? 'Edit contact details…' : 'Edit title page, copyright and dedication…'}
          </button>
        </div>
        <p className="mt-3 text-xs text-muted">
          Empty scenes are left out. Codex links become plain text.
        </p>
      </Dialog>
      {detailsOpen && (
        <BookDetailsDialog
          bookId={book.id}
          open={detailsOpen}
          initialTab={manuscript ? 'submission' : 'title'}
          onOpenChange={(o) => {
            setDetailsOpen(o);
            if (!o) {
              const latest = qc.getQueryData<Book[]>(keys.binder)?.find((b) => b.id === book.id);
              if (latest) setAuthor(latest.details.author);
            }
          }}
        />
      )}
    </>
  );
}

function Check({
  label,
  checked,
  onChange,
  className,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  className?: string;
}) {
  return (
    <label className={cn('flex items-center gap-2 text-sm', className)}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}
