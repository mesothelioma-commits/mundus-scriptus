import { useEffect, useMemo, useState } from 'react';
import { Dices, Plus, RefreshCw, Timer, X } from 'lucide-react';
import { SPARK_KINDS, drawSpark, newSeed, type SparkKind } from '@wb/core/shared';
import { useCurrentWorld, useEntries, useHiddenTypes } from '@/lib/queries';
import { cn } from '@/lib/cn';
import { Button } from '@/components/ui/Button';
import { Select, Textarea } from '@/components/ui/Field';
import { SidePane } from '@/components/ui/SidePane';

/**
 * Sparks for when ideas run dry: "what if" questions built from the codex, story dice,
 * complications and nudges, and a timed freewrite. Anything worth keeping becomes a note.
 */
export function Sparks({
  onKeep,
  onClose,
}: {
  onKeep: (text: string) => void;
  onClose: () => void;
}) {
  const entries = useEntries().data;
  const hidden = useHiddenTypes();
  const genre = useCurrentWorld().data?.world.genre ?? 'blank';
  const [kind, setKind] = useState<SparkKind>('whatif');
  const [seed, setSeed] = useState(newSeed);
  const pool = useMemo(
    () =>
      (entries ?? [])
        .filter((e) => !hidden.has(e.type))
        .map((e) => ({ name: e.name, type: e.type })),
    [entries, hidden],
  );
  const spark = useMemo(() => drawSpark(kind, seed, pool, genre), [kind, seed, pool, genre]);

  return (
    <SidePane
      open
      onOpenChange={(o) => !o && onClose()}
      ownHeader
      title="Sparks"
      ariaLabel="Sparks"
      className="flex w-[20rem] shrink-0 flex-col overflow-y-auto border-l bg-surface p-4"
    >
      <div className="flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2">
        <h2 className="flex items-center gap-2 font-heading text-lg">
          <Dices className="size-4 text-accent" /> Sparks
        </h2>
        <Button variant="quiet" size="icon-sm" aria-label="Close sparks" onClick={onClose}>
          <X className="size-3.5" />
        </Button>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-1.5" role="radiogroup" aria-label="Kind of spark">
        {SPARK_KINDS.map((k) => (
          <button
            key={k.id}
            type="button"
            role="radio"
            aria-checked={kind === k.id}
            title={k.hint}
            onClick={() => {
              setKind(k.id);
              setSeed(newSeed());
            }}
            className={cn(
              'rounded-control border px-2 py-1.5 text-sm',
              kind === k.id ? 'border-accent bg-accent-soft text-ink' : 'text-muted hover:text-ink',
            )}
          >
            {k.label}
          </button>
        ))}
      </div>

      <div className="mt-4 rounded-card border bg-raised p-4" data-testid="spark">
        {spark.faces ? (
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-sm">
            {spark.faces.map((f) => (
              <div key={f.label} className="contents">
                <dt className="text-muted">{f.label}</dt>
                <dd className="font-medium">{f.value}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="font-heading text-lg">{spark.text}</p>
        )}
      </div>
      <div className="mt-2 flex gap-2">
        <Button variant="secondary" size="sm" onClick={() => setSeed(newSeed())}>
          <RefreshCw className="size-3.5" /> Again
        </Button>
        <Button size="sm" onClick={() => onKeep(spark.text)}>
          <Plus className="size-3.5" /> Keep as note
        </Button>
      </div>

      <Freewrite onKeep={onKeep} prompt={kind === 'dice' ? undefined : spark.text} />
    </SidePane>
  );
}

/** Write without stopping for a few minutes; keep the result as a note. */
function Freewrite({ onKeep, prompt }: { onKeep: (text: string) => void; prompt?: string }) {
  const [minutes, setMinutes] = useState(10);
  const [endsAt, setEndsAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [text, setText] = useState('');
  const left = endsAt ? Math.max(0, endsAt - now) : 0;
  const running = endsAt !== null && left > 0;

  useEffect(() => {
    if (!endsAt) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [endsAt]);

  const mm = Math.floor(left / 60000);
  const ss = Math.floor((left % 60000) / 1000);

  return (
    <section className="mt-8 border-t pt-4">
      <h3 className="flex items-center gap-2 font-ui text-sm font-medium">
        <Timer className="size-4 text-muted" /> Freewrite
      </h3>
      <p className="mt-1 text-xs text-muted">
        Write without stopping or fixing anything until the time runs out.
        {prompt ? ' Start from the spark above, or anywhere.' : ''}
      </p>
      {endsAt === null ? (
        <div className="mt-2 flex items-center gap-2">
          <Select
            aria-label="Minutes"
            value={minutes}
            onChange={(e) => setMinutes(Number(e.target.value))}
            className="h-8 w-auto py-0 text-sm"
          >
            {[5, 10, 15, 20].map((m) => (
              <option key={m} value={m}>
                {m} minutes
              </option>
            ))}
          </Select>
          <Button
            size="sm"
            onClick={() => {
              setText('');
              setNow(Date.now());
              setEndsAt(Date.now() + minutes * 60_000);
            }}
          >
            Start
          </Button>
        </div>
      ) : (
        <>
          <div className="mt-2 font-ui text-sm tabular-nums text-muted" aria-live="polite">
            {running ? `${mm}:${String(ss).padStart(2, '0')} left` : 'Time’s up.'}
          </div>
          <Textarea
            aria-label="Freewrite"
            autoFocus
            className="mt-2 min-h-[10rem] font-manuscript"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <div className="mt-2 flex gap-2">
            <Button
              size="sm"
              disabled={!text.trim()}
              onClick={() => {
                onKeep(text.trim());
                setEndsAt(null);
                setText('');
              }}
            >
              <Plus className="size-3.5" /> Keep as note
            </Button>
            <Button
              variant="quiet"
              size="sm"
              onClick={() => {
                setEndsAt(null);
                setText('');
              }}
            >
              {running ? 'Stop' : 'Discard'}
            </Button>
          </div>
        </>
      )}
    </section>
  );
}
