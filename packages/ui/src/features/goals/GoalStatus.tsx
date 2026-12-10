import { useState } from 'react';
import { Flame } from 'lucide-react';
import type { Book } from '@wb/core/shared';
import { patch } from '@/lib/api';
import { keys, useBinderMutation, useGoals, useSetDailyGoal } from '@/lib/queries';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { FieldRow, Input } from '@/components/ui/Field';
import { toastError } from '@/components/ui/Toast';
import { WordsChart } from './WordsChart';

/** Days from today until `deadline` (inclusive of today), or null. */
export function daysUntil(deadline: string | null, today = new Date()): number | null {
  if (!deadline) return null;
  const [y, m, d] = deadline.split('-').map(Number) as [number, number, number];
  const end = new Date(y, m - 1, d);
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((end.getTime() - start.getTime()) / 86_400_000) + 1;
}

/** Words per day needed to reach `goal` by the deadline, or null if not applicable. */
export function wordsPerDay(
  goal: number | null,
  words: number,
  deadline: string | null,
  today = new Date(),
): number | null {
  const days = daysUntil(deadline, today);
  if (!goal || days === null || days <= 0) return null;
  return Math.max(0, Math.ceil((goal - words) / days));
}

export function ProgressRing({ value, size = 14 }: { value: number; size?: number }) {
  const r = size / 2 - 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value));
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden>
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke="var(--wb-line-strong)"
        strokeWidth="2.5"
      />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke={v >= 1 ? 'var(--wb-success)' : 'var(--wb-accent)'}
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeDasharray={`${c * v} ${c}`}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />
    </svg>
  );
}

/** Today's progress and the book target, in the status bar. Opens the goals dialog. */
export function GoalStatus({
  book,
  bookWords,
  sessionWords,
}: {
  book: Book;
  bookWords: number;
  sessionWords: number;
}) {
  const goals = useGoals();
  const [open, setOpen] = useState(false);
  const today = goals.data?.today.words ?? 0;
  const daily = goals.data?.dailyGoal ?? null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex items-center gap-4 hover:text-ink"
        data-testid="goal-status"
      >
        <span className="flex items-center gap-1.5">
          {daily && <ProgressRing value={today / daily} />}
          Today: {today.toLocaleString()}
          {daily ? ` of ${daily.toLocaleString()}` : ''}
        </span>
        {book.wordGoal && (
          <span className="flex items-center gap-1.5">
            <ProgressRing value={bookWords / book.wordGoal} />
            Book goal: {Math.round((bookWords / book.wordGoal) * 100)}%
          </span>
        )}
        <span>Session: {sessionWords.toLocaleString()}</span>
        {!daily && !book.wordGoal && <span className="text-accent">Set a goal</span>}
      </button>
      <GoalsDialog open={open} onOpenChange={setOpen} book={book} bookWords={bookWords} />
    </>
  );
}

function GoalsDialog({
  open,
  onOpenChange,
  book,
  bookWords,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  book: Book;
  bookWords: number;
}) {
  const goals = useGoals();
  const setDaily = useSetDailyGoal();
  const qc = useQueryClient();
  const saveBook = useBinderMutation((body: Partial<Book>) => patch(`/books/${book.id}`, body));
  const [daily, setDailyText] = useState('');
  const [target, setTarget] = useState('');
  const [deadline, setDeadline] = useState('');
  const [wasOpen, setWasOpen] = useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setDailyText(goals.data?.dailyGoal ? String(goals.data.dailyGoal) : '');
      setTarget(book.wordGoal ? String(book.wordGoal) : '');
      setDeadline(book.deadline ?? '');
    }
  }

  const toNum = (s: string) => (s.trim() && Number(s) > 0 ? Math.round(Number(s)) : null);
  const perDay = wordsPerDay(toNum(target), bookWords, deadline || null);
  const left = daysUntil(deadline || null);

  const save = async () => {
    try {
      await setDaily.mutateAsync(toNum(daily));
      await saveBook.mutateAsync({ wordGoal: toNum(target), deadline: deadline || null });
      void qc.invalidateQueries({ queryKey: keys.binder });
      onOpenChange(false);
    } catch (e) {
      toastError(e);
    }
  };

  const s = goals.data;

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Writing goals"
      width="w-[40rem]"
      footer={
        <>
          <Button variant="quiet" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={save}>Save goals</Button>
        </>
      }
    >
      {s && (
        <div className="mb-6 flex items-end gap-8">
          <div>
            <div className="text-sm text-muted">Today</div>
            <div className="font-heading text-2xl sm:text-display tabular-nums">
              {s.today.words.toLocaleString()}
            </div>
          </div>
          <div>
            <div className="text-sm text-muted">{book.title}</div>
            <div className="font-heading text-2xl tabular-nums">
              {bookWords.toLocaleString()} words
            </div>
          </div>
          {s.streak > 0 && (
            <div className="flex items-center gap-1.5 pb-1 text-sm">
              <Flame className="size-4 text-warning" aria-hidden />
              {s.streak === 1 ? '1 day in a row' : `${s.streak} days in a row`}
            </div>
          )}
        </div>
      )}

      {s && <WordsChart days={s.history} goal={s.dailyGoal} />}

      <div className="mt-6 grid grid-cols-3 gap-4">
        <FieldRow label="Daily goal" help="Words per day, for this world.">
          {(id) => (
            <Input
              id={id}
              type="number"
              min={1}
              value={daily}
              onChange={(e) => setDailyText(e.target.value)}
              placeholder="e.g. 1000"
            />
          )}
        </FieldRow>
        <FieldRow label={`${book.title} target`} help="Total words for this book.">
          {(id) => (
            <Input
              id={id}
              type="number"
              min={1}
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              placeholder="e.g. 90000"
            />
          )}
        </FieldRow>
        <FieldRow label="Deadline" help="Optional.">
          {(id) => (
            <Input
              id={id}
              type="date"
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
            />
          )}
        </FieldRow>
      </div>
      {perDay !== null && left !== null && (
        <p className="mt-4 rounded-card bg-accent-soft px-3 py-2 text-sm" role="status">
          {perDay === 0
            ? 'You have reached this target.'
            : `To finish by the deadline, write about ${perDay.toLocaleString()} words a day for the next ${left} days.`}
        </p>
      )}
      {deadline && left !== null && left <= 0 && (
        <p className="mt-4 text-sm text-warning">
          That deadline has passed. Pick a new date to see a daily pace.
        </p>
      )}
    </Dialog>
  );
}
