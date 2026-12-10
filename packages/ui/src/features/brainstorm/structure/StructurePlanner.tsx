import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, BookPlus, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import {
  FRAMEWORKS,
  PREMISE_STEPS,
  beatsFromFramework,
  beatFit,
  beatStatus,
  chapterSpans,
  newPlanId,
  type Beat,
  type BinderBook,
  type BeatStatus,
  type Brainstorm,
  type ChapterSpan,
  type Chapter,
  type Plotline,
  type Scene,
  type StructurePlan,
} from '@wb/core/shared';
import { patch, post } from '@/lib/api';
import {
  keys,
  useBinder,
  useBrainstorms,
  useCreateBrainstorm,
  useUpdateBrainstorm,
} from '@/lib/queries';
import { useUi } from '@/app/store';
import { cn } from '@/lib/cn';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog, Dialog } from '@/components/ui/Dialog';
import { Select } from '@/components/ui/Field';
import { Segmented } from '@/components/ui/Segmented';
import { toast, toastError } from '@/components/ui/Toast';
import { useManuscriptLabels } from '@/features/manuscript/labels';
import { AutoText } from '../AutoText';

/** Plan a book's shape: premise, beats from a framework (or your own), and plotlines. */
export function StructurePlanner() {
  const books = useBinder().data ?? [];
  const { brainstormBookId, openBrainstorm } = useUi();
  const plans = useBrainstorms('structure');
  const book = books.find((b) => b.id === brainstormBookId) ?? books[0];
  const plan = book ? plans.data?.find((p) => p.subjectId === book.id) : undefined;

  if (!book || plans.isPending) return null;
  return (
    <div className="h-full overflow-y-auto px-4 sm:px-8 py-6">
      <div className="mx-auto max-w-[60rem]">
        {books.length > 1 && (
          <Select
            aria-label="Book"
            value={book.id}
            onChange={(e) => openBrainstorm('structure', { bookId: e.target.value })}
            className="mb-4 w-auto"
          >
            {books.map((b) => (
              <option key={b.id} value={b.id}>
                {b.title}
              </option>
            ))}
          </Select>
        )}
        {plan ? <Plan key={plan.id} plan={plan} book={book} /> : <ChooseFramework book={book} />}
      </div>
    </div>
  );
}

function ChooseFramework({ book, onChosen }: { book: BinderBook; onChosen?: () => void }) {
  const create = useCreateBrainstorm();
  const start = (framework: string | null) =>
    create.mutate(
      {
        kind: 'structure',
        subjectId: book.id,
        data: { framework, beats: framework ? beatsFromFramework(framework) : [] },
      },
      { onSuccess: onChosen, onError: toastError },
    );
  return (
    <div>
      <h2 className="font-heading text-2xl">Plan the shape of {book.title}</h2>
      <p className="mt-1 max-w-[40rem] text-muted">
        Pick a structure to start from. Its beats are only a guide: rename, move or delete them, add
        your own, and attach chapters as you write.
      </p>
      <ul className="mt-6 grid grid-cols-2 gap-3">
        {FRAMEWORKS.map((f) => (
          <li key={f.id}>
            <button
              type="button"
              onClick={() => start(f.id)}
              className="h-full w-full rounded-card border bg-surface p-4 text-left hover:border-line-strong"
            >
              <span className="flex items-baseline justify-between gap-2 max-sm:flex-wrap max-sm:gap-y-2">
                <span className="font-heading text-lg">{f.name}</span>
                <span className="text-xs text-muted">{f.beats.length} beats</span>
              </span>
              <span className="mt-1 block text-sm">{f.summary}</span>
              <span className="mt-2 block text-xs text-muted">{f.credit}</span>
            </button>
          </li>
        ))}
        <li>
          <button
            type="button"
            onClick={() => start(null)}
            className="h-full w-full rounded-card border border-dashed p-4 text-left hover:border-line-strong"
          >
            <span className="font-heading text-lg">Start blank</span>
            <span className="mt-1 block text-sm">Add your own beats from scratch.</span>
          </button>
        </li>
      </ul>
    </div>
  );
}

function Plan({ plan, book }: { plan: Brainstorm<'structure'>; book: BinderBook }) {
  const update = useUpdateBrainstorm('structure');
  const [view, setView] = useState<'beats' | 'plotlines'>('beats');
  const [restart, setRestart] = useState(false);
  const d = plan.data;
  // Open to start with when there is a premise to see; then it stays as the writer leaves it.
  const [premiseOpen, setPremiseOpen] = useState(() =>
    Object.values(d.premise).some((v) => v.trim()),
  );
  const set = (dataPatch: Partial<StructurePlan>) =>
    update.mutate({ id: plan.id, dataPatch }, { onError: toastError });
  const framework = FRAMEWORKS.find((f) => f.id === d.framework);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-heading text-2xl">{book.title}</h2>
          <p className="text-sm text-muted">
            {framework ? `${framework.name} · ${framework.credit}` : 'Your own structure'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Segmented
            label="Structure view"
            value={view}
            onChange={setView}
            options={[
              { value: 'beats', label: 'Beats' },
              { value: 'plotlines', label: 'Plotlines' },
            ]}
          />
          <Button variant="quiet" size="sm" onClick={() => setRestart(true)}>
            <RotateCcw className="size-3.5" /> Change structure
          </Button>
        </div>
      </div>

      <details
        className="group rounded-card border bg-surface p-4"
        open={premiseOpen}
        onToggle={(e) => setPremiseOpen(e.currentTarget.open)}
      >
        <summary className="cursor-pointer font-ui text-sm font-medium text-muted select-none">
          Premise
          <span className="ml-2 font-normal">
            {d.premise.logline.trim() ? `· ${d.premise.logline.trim()}` : '· one line, then more'}
          </span>
        </summary>
        <div className="mt-3 space-y-3">
          {PREMISE_STEPS.map((s) => (
            <label key={s.key} className="block">
              <span className="block text-sm font-medium">{s.label}</span>
              <AutoText
                aria-label={s.label}
                placeholder={s.hint}
                value={d.premise[s.key]}
                onSave={(v) => set({ premise: { ...d.premise, [s.key]: v } })}
              />
            </label>
          ))}
        </div>
      </details>

      {view === 'beats' ? (
        <Beats plan={plan} book={book} set={set} />
      ) : (
        <Plotlines plan={plan} book={book} set={set} />
      )}

      <ConfirmDialog
        open={restart}
        onOpenChange={setRestart}
        title="Start the beats again?"
        description="The beats and their notes are replaced by the structure you choose next. Your premise and plotlines stay."
        confirmLabel="Choose again"
        onConfirm={() => {
          set({ beats: [], framework: null });
          setRestart(false);
          toast('Pick a structure below, or add beats of your own.');
        }}
      />
    </div>
  );
}

function Beats({
  plan,
  book,
  set,
}: {
  plan: Brainstorm<'structure'>;
  book: BinderBook;
  set: (p: Partial<StructurePlan>) => void;
}) {
  const qc = useQueryClient();
  const labels = useManuscriptLabels();
  const [making, setMaking] = useState(false);
  const [busy, setBusy] = useState(false);
  const beats = plan.data.beats;
  const spans = useMemo(() => chapterSpans(book), [book]);

  const setBeats = (next: Beat[]) => set({ beats: next });
  const change = (id: string, p: Partial<Beat>) =>
    setBeats(beats.map((b) => (b.id === id ? { ...b, ...p } : b)));
  const move = (i: number, by: number) => {
    const next = [...beats];
    const [b] = next.splice(i, 1);
    next.splice(i + by, 0, b!);
    setBeats(next);
  };

  if (beats.length === 0)
    return (
      <div>
        <ChooseFrameworkInline
          onPick={(fw) => set({ framework: fw, beats: beatsFromFramework(fw) })}
        />
        <Button
          className="mt-4"
          variant="secondary"
          onClick={() =>
            setBeats([
              {
                id: newPlanId(),
                name: 'New beat',
                guidance: '',
                position: null,
                notes: '',
                chapterIds: [],
              },
            ])
          }
        >
          <Plus className="size-4" /> Add a beat of your own
        </Button>
      </div>
    );

  /** One chapter (with a first scene holding the beat's notes) per beat, in order. */
  const createChapters = async (ids: Set<string>) => {
    setBusy(true);
    try {
      let next = beats;
      let made = 0;
      for (const beat of beats.filter((b) => ids.has(b.id))) {
        const chapter = await post<Chapter>('/chapters', { bookId: book.id, title: beat.name });
        const scene = await post<Scene>('/scenes', { chapterId: chapter.id, title: '' });
        const synopsis = beat.notes.trim() || beat.guidance;
        if (synopsis) await patch(`/scenes/${scene.id}`, { synopsis });
        next = next.map((b) =>
          b.id === beat.id ? { ...b, chapterIds: [...b.chapterIds, chapter.id] } : b,
        );
        made++;
      }
      setBeats(next);
      toast(`${made} ${made === 1 ? 'chapter' : 'chapters'} added to ${book.title}`);
      setMaking(false);
    } catch (err) {
      toastError(err);
    } finally {
      setBusy(false);
      void qc.invalidateQueries({ queryKey: keys.binder });
    }
  };
  const unattached = beats.filter((b) => !b.chapterIds.some((id) => id in spans));

  return (
    <section>
      <p className="mb-3 text-sm text-muted">
        Attach the chapters you’ve written to the beats they cover, or make new chapters from beats
        you haven’t written yet. Positions are measured by word count.
      </p>
      <ShapeBar beats={beats} book={book} spans={spans} />
      <ol className="mt-4 space-y-3">
        {beats.map((beat, i) => {
          const attached = beat.chapterIds.filter((id) => id in spans);
          const status = beatStatus(beat, spans);
          return (
            <li key={beat.id} className="rounded-card border bg-surface p-4">
              <div className="flex items-center gap-2">
                <StatusChip status={status} />
                <input
                  aria-label="Beat name"
                  className="min-w-0 flex-1 bg-transparent font-heading text-lg outline-none"
                  defaultValue={beat.name}
                  onBlur={(e) =>
                    e.target.value !== beat.name && change(beat.id, { name: e.target.value })
                  }
                />
                <label
                  className="flex items-center gap-1 text-xs text-muted"
                  title="Where this beat usually falls, as a share of the whole book"
                >
                  aim ≈
                  <input
                    type="number"
                    min={0}
                    max={100}
                    aria-label="Where this beat falls, in percent"
                    className="field h-7 w-16 px-1.5 text-xs"
                    defaultValue={beat.position ?? ''}
                    onBlur={(e) => {
                      const v =
                        e.target.value === ''
                          ? null
                          : Math.max(0, Math.min(100, Number(e.target.value)));
                      if (v !== beat.position) change(beat.id, { position: v });
                    }}
                  />
                  %
                </label>
                <Button
                  variant="quiet"
                  size="icon-sm"
                  aria-label="Move up"
                  disabled={i === 0}
                  onClick={() => move(i, -1)}
                >
                  <ArrowUp className="size-3.5" />
                </Button>
                <Button
                  variant="quiet"
                  size="icon-sm"
                  aria-label="Move down"
                  disabled={i === beats.length - 1}
                  onClick={() => move(i, 1)}
                >
                  <ArrowDown className="size-3.5" />
                </Button>
                <Button
                  variant="quiet"
                  size="icon-sm"
                  aria-label={`Delete beat ${beat.name}`}
                  onClick={() => setBeats(beats.filter((b) => b.id !== beat.id))}
                >
                  <Trash2 className="size-3.5" />
                </Button>
              </div>
              {beat.guidance && <p className="text-sm text-muted">{beat.guidance}</p>}
              <AutoText
                className="mt-2"
                aria-label={`Notes for ${beat.name}`}
                placeholder="What happens here in your story?"
                value={beat.notes}
                onSave={(notes) => change(beat.id, { notes })}
              />
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                {attached.map((id) => {
                  const span = spans[id]!;
                  const fit = beatFit(beat.position, span);
                  const range = `${Math.round(span.start)}–${Math.round(span.end)}%`;
                  return (
                    <span
                      key={id}
                      data-testid="attached-chapter"
                      title={
                        `${labels.chapter.get(id)} covers ${range} of the book, measured by ` +
                        `word count.` +
                        (beat.position !== null
                          ? ` This beat aims for about ${beat.position}% of the way through.`
                          : '')
                      }
                      className="inline-flex h-7 items-center gap-1.5 rounded-control border bg-panel px-2 text-sm"
                    >
                      {labels.chapter.get(id)}
                      <span className="text-xs text-muted">{range}</span>
                      {fit && (
                        <span
                          className={cn('text-xs', fit === 'on' ? 'text-accent' : 'text-warning')}
                        >
                          · {FIT_LABEL[fit]}
                        </span>
                      )}
                      <button
                        type="button"
                        aria-label={`Detach ${labels.chapter.get(id)}`}
                        className="text-muted hover:text-ink"
                        onClick={() =>
                          change(beat.id, { chapterIds: beat.chapterIds.filter((c) => c !== id) })
                        }
                      >
                        <X className="size-3.5" />
                      </button>
                    </span>
                  );
                })}
                {book.chapters.length > attached.length && (
                  <Select
                    aria-label={`Attach a chapter to ${beat.name}`}
                    value=""
                    onChange={(e) =>
                      e.target.value &&
                      change(beat.id, { chapterIds: [...beat.chapterIds, e.target.value] })
                    }
                    className="h-7 w-auto py-0 text-sm"
                  >
                    <option value="">Attach a chapter…</option>
                    {book.chapters
                      .filter((c) => !attached.includes(c.id))
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {labels.chapter.get(c.id)}
                        </option>
                      ))}
                  </Select>
                )}
                {attached.length === 0 && (
                  <Button
                    variant="quiet"
                    size="sm"
                    disabled={busy}
                    onClick={() => void createChapters(new Set([beat.id]))}
                  >
                    <BookPlus className="size-3.5" /> New chapter from this beat
                  </Button>
                )}
              </div>
            </li>
          );
        })}
      </ol>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button
          variant="secondary"
          onClick={() =>
            setBeats([
              ...beats,
              {
                id: newPlanId(),
                name: 'New beat',
                guidance: '',
                position: null,
                notes: '',
                chapterIds: [],
              },
            ])
          }
        >
          <Plus className="size-4" /> Add beat
        </Button>
        {unattached.length > 0 && (
          <Button variant="secondary" disabled={busy} onClick={() => setMaking(true)}>
            <BookPlus className="size-4" /> Make chapters for beats without one ({unattached.length}
            )
          </Button>
        )}
      </div>
      <MakeChapters
        open={making}
        onOpenChange={setMaking}
        beats={unattached}
        busy={busy}
        onMake={(ids) => void createChapters(ids)}
      />
    </section>
  );
}

const FIT_LABEL = { on: 'on target', early: 'earlier than the beat', late: 'later than the beat' };

function StatusChip({ status }: { status: BeatStatus }) {
  const label = { empty: 'Not started', planned: 'Planned', written: 'Written' }[status];
  return (
    <span
      data-testid="beat-status"
      title={
        {
          empty: 'No notes or chapters yet',
          planned: 'Has notes, or a chapter with no words yet',
          written: 'An attached chapter has words in it',
        }[status]
      }
      className={cn(
        'shrink-0 rounded-full border px-2 py-0.5 text-xs',
        status === 'written' && 'border-accent bg-accent-soft text-ink',
        status === 'planned' && 'text-ink',
        status === 'empty' && 'border-dashed text-muted',
      )}
    >
      {label}
    </span>
  );
}

/** Choose which of the beats without a chapter become chapters. */
function MakeChapters({
  open,
  onOpenChange,
  beats,
  busy,
  onMake,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  beats: Beat[];
  busy: boolean;
  onMake: (ids: Set<string>) => void;
}) {
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [wasOpen, setWasOpen] = useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setPicked(new Set());
  }
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Make chapters from beats"
      description="Each beat becomes a chapter at the end of the book, with a first scene whose synopsis is the beat’s notes. Tick the ones you want. Beats that already have a chapter aren’t listed."
      footer={
        <>
          <Button variant="quiet" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button disabled={picked.size === 0 || busy} onClick={() => onMake(picked)}>
            {picked.size
              ? `Make ${picked.size} ${picked.size === 1 ? 'chapter' : 'chapters'}`
              : 'Make chapters'}
          </Button>
        </>
      }
    >
      <button
        type="button"
        className="mb-2 text-sm text-accent hover:underline"
        onClick={() =>
          setPicked(picked.size === beats.length ? new Set() : new Set(beats.map((b) => b.id)))
        }
      >
        {picked.size === beats.length ? 'Untick all' : 'Tick all'}
      </button>
      <ul className="max-h-[50vh] space-y-1.5 overflow-y-auto">
        {beats.map((b) => (
          <li key={b.id}>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={picked.has(b.id)}
                onChange={(e) => {
                  const next = new Set(picked);
                  if (e.target.checked) next.add(b.id);
                  else next.delete(b.id);
                  setPicked(next);
                }}
              />
              {b.name || 'Untitled beat'}
            </label>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}

function ChooseFrameworkInline({ onPick }: { onPick: (id: string) => void }) {
  return (
    <div>
      <h3 className="font-ui text-sm font-medium text-muted">Start from a structure</h3>
      <div className="mt-2 flex flex-wrap gap-2">
        {FRAMEWORKS.map((f) => (
          <Button
            key={f.id}
            variant="secondary"
            size="sm"
            onClick={() => onPick(f.id)}
            title={f.summary}
          >
            {f.name}
          </Button>
        ))}
      </div>
    </div>
  );
}

/**
 * The book as a bar from start to end: where each beat aims to fall (ticks above) and the
 * stretch each attached chapter covers (bars below), by word count.
 */
function ShapeBar({
  beats,
  book,
  spans,
}: {
  beats: Beat[];
  book: BinderBook;
  spans: Record<string, ChapterSpan>;
}) {
  const placed = beats.filter((b) => b.position !== null);
  if (placed.length === 0) return null;
  return (
    <div
      aria-label="Where the beats fall in the book"
      role="img"
      className="relative mx-2 mt-2 mb-6 h-10"
    >
      <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-line" />
      {placed.map((b) => (
        <span
          key={b.id}
          title={`${b.name}: aims for about ${b.position}%`}
          className="absolute top-0 h-5 w-px bg-ink"
          style={{ left: `${b.position}%` }}
        />
      ))}
      {beats.flatMap((b) =>
        b.chapterIds
          .filter((id) => id in spans)
          .map((id) => {
            const span = spans[id]!;
            const fit = beatFit(b.position, span);
            return (
              <span
                key={`${b.id}:${id}`}
                title={`${b.name}: chapter covers ${Math.round(span.start)}–${Math.round(span.end)}%`}
                className={cn(
                  'absolute bottom-0 h-1.5 rounded-full',
                  fit && fit !== 'on' ? 'bg-warning' : 'bg-accent',
                )}
                style={{
                  left: `${span.start}%`,
                  width: `max(${span.end - span.start}%, 0.375rem)`,
                }}
              />
            );
          }),
      )}
      <span className="absolute -bottom-5 left-0 text-xs text-muted">Start</span>
      <span className="absolute right-0 -bottom-5 text-xs text-muted">
        End · {book.chapters.length} {book.chapters.length === 1 ? 'chapter' : 'chapters'}
      </span>
    </div>
  );
}

/** Plotlines down the side, chapters across the top, a note where they meet. */
function Plotlines({
  plan,
  book,
  set,
}: {
  plan: Brainstorm<'structure'>;
  book: BinderBook;
  set: (p: Partial<StructurePlan>) => void;
}) {
  const labels = useManuscriptLabels();
  const { plotlines, cells } = plan.data;
  const setLines = (next: Plotline[]) => set({ plotlines: next });
  const add = () =>
    setLines([
      ...plotlines,
      {
        id: newPlanId(),
        name: plotlines.length === 0 ? 'Main plot' : `Subplot ${plotlines.length}`,
        color: ((plotlines.length % 6) + 1) as Plotline['color'],
      },
    ]);

  if (plotlines.length === 0)
    return (
      <div className="rounded-card border border-dashed p-6 text-center">
        <p className="text-muted">
          Follow each thread through the book: the main plot, subplots, a romance, a character’s
          arc. Each gets a row; each chapter a column.
        </p>
        <Button className="mt-3" onClick={add}>
          <Plus className="size-4" /> Add a plotline
        </Button>
      </div>
    );

  return (
    <section>
      <div className="overflow-x-auto rounded-card border bg-surface">
        <table className="w-max border-collapse text-sm">
          <thead>
            <tr>
              <th className="sticky left-0 z-10 w-[12rem] border-r border-b bg-surface p-2 text-left font-medium">
                Plotline
              </th>
              {book.chapters.map((c) => (
                <th key={c.id} className="w-[12rem] border-b p-2 text-left font-medium">
                  {labels.chapter.get(c.id)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {plotlines.map((line) => (
              <tr key={line.id} className={`note-c${line.color}`}>
                <th className="sticky left-0 z-10 border-r border-b bg-surface p-2 text-left align-top font-normal">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      aria-label={`Change color of ${line.name}`}
                      className="note-dot size-3 shrink-0 rounded-full"
                      onClick={() =>
                        setLines(
                          plotlines.map((l) =>
                            l.id === line.id
                              ? { ...l, color: ((l.color % 6) + 1) as Plotline['color'] }
                              : l,
                          ),
                        )
                      }
                    />
                    <input
                      aria-label="Plotline name"
                      className="min-w-0 flex-1 bg-transparent font-medium outline-none"
                      defaultValue={line.name}
                      onBlur={(e) =>
                        e.target.value !== line.name &&
                        setLines(
                          plotlines.map((l) =>
                            l.id === line.id ? { ...l, name: e.target.value } : l,
                          ),
                        )
                      }
                    />
                    <button
                      type="button"
                      aria-label={`Delete plotline ${line.name}`}
                      className="text-muted hover:text-ink"
                      onClick={() => setLines(plotlines.filter((l) => l.id !== line.id))}
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                </th>
                {book.chapters.map((c) => {
                  const key = `${line.id}:${c.id}`;
                  return (
                    <td key={c.id} className="border-b p-1 align-top">
                      <AutoText
                        aria-label={`${line.name} in ${labels.chapter.get(c.id)}`}
                        className={cn('min-h-[3.5rem] text-sm', cells[key] && 'note-wash')}
                        value={cells[key] ?? ''}
                        onSave={(v) => {
                          const next = { ...cells };
                          if (v.trim()) next[key] = v;
                          else delete next[key];
                          set({ cells: next });
                        }}
                      />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Button className="mt-3" variant="secondary" onClick={add}>
        <Plus className="size-4" /> Add plotline
      </Button>
    </section>
  );
}
