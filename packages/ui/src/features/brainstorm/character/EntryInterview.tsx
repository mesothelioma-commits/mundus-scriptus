import { ChevronRight, Lightbulb } from 'lucide-react';
import { useBrainstorms } from '@/lib/queries';
import { useUi } from '@/app/store';

/**
 * A character's pinned interview answers, shown in their Codex entry so they don't have to
 * be copied into a field. Folded away until opened; hidden when nothing is pinned.
 */
export function EntryInterview({ entryId, name }: { entryId: string; name: string }) {
  const workshop = useBrainstorms('character').data?.find((w) => w.subjectId === entryId);
  const openBrainstorm = useUi((s) => s.openBrainstorm);
  const answers = workshop?.data.answers ?? [];
  const pinned = answers.filter((a) => a.pinned && a.answer.trim());
  if (pinned.length === 0) return null;
  const more = answers.length - pinned.length;
  return (
    <details className="group mt-8" aria-label="Interview">
      <summary className="mb-3 flex cursor-pointer list-none items-center gap-1.5 border-b pb-1.5 select-none">
        <ChevronRight className="size-4 text-muted transition-transform group-open:rotate-90" />
        <h3 className="flex-1 text-lg">Interview</h3>
        <span className="text-xs text-muted">
          {pinned.length} pinned {pinned.length === 1 ? 'answer' : 'answers'}
        </span>
      </summary>
      <dl className="space-y-3">
        {pinned.map((a) => (
          <div key={a.id}>
            <dt className="text-sm font-medium">{a.question}</dt>
            <dd className="mt-0.5 font-manuscript whitespace-pre-wrap">{a.answer}</dd>
          </div>
        ))}
      </dl>
      <button
        type="button"
        className="mt-3 inline-flex items-center gap-1.5 text-sm text-accent hover:underline"
        onClick={() => openBrainstorm('characters', { characterId: entryId })}
      >
        <Lightbulb className="size-3.5" />
        {more > 0
          ? `${more} more ${more === 1 ? 'answer' : 'answers'} in ${name}’s workshop`
          : `Open ${name}’s workshop`}
      </button>
    </details>
  );
}
