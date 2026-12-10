import { HARDNESS } from '@wb/core/shared';
import { cn } from '@/lib/cn';
import { FieldRow, Textarea } from '@/components/ui/Field';
import { HARDNESS_HELP, type Draft } from './SystemWorkspace';

/** The questions every magic system has to answer. */
const PROMPTS: { key: string; label: string; placeholder: string }[] = [
  {
    key: 'source',
    label: 'Where the power comes from',
    placeholder: 'A god? The land? The caster’s own life? Something nobody understands?',
  },
  {
    key: 'access',
    label: 'Who can use it',
    placeholder: 'Anyone who studies? Only the born-gifted? Those who make a bargain?',
  },
  {
    key: 'learning',
    label: 'How it is learned',
    placeholder: 'Apprenticeship, academies, scripture, instinct, a terrible awakening…',
  },
  {
    key: 'costs',
    label: 'What it costs',
    placeholder: 'Every working should cost something: strength, years, memories, money, sanity.',
  },
  {
    key: 'limits',
    label: 'What it cannot do',
    placeholder: 'Limits make magic interesting. What is impossible, even for the greatest?',
  },
  {
    key: 'drawbacks',
    label: 'Risks and side effects',
    placeholder: 'What happens when it goes wrong, or is overused?',
  },
  {
    key: 'society',
    label: 'Place in society',
    placeholder: 'Is it revered, feared, outlawed, taxed, licensed, hidden?',
  },
  {
    key: 'history',
    label: 'History',
    placeholder: 'How was it discovered? How has it changed the world?',
  },
];

export function OverviewTab({ draft }: { draft: Draft }) {
  const hardness =
    typeof draft.draft.fields.hardness === 'string' ? draft.draft.fields.hardness : null;
  const str = (k: string) =>
    typeof draft.draft.fields[k] === 'string' ? (draft.draft.fields[k] as string) : '';

  return (
    <div className="mx-auto max-w-[56rem] px-4 sm:px-8 py-6">
      <FieldRow label="In a sentence" help="Shown on hover cards when you mention this system.">
        {(id) => (
          <Textarea
            id={id}
            value={draft.draft.summary}
            onChange={(e) => draft.update({ summary: e.target.value })}
            placeholder="What makes this magic distinctive?"
          />
        )}
      </FieldRow>

      <fieldset className="mt-8">
        <legend className="mb-1 font-heading text-lg">How hard is this magic?</legend>
        <p className="mb-3 text-sm text-muted">
          Hard magic follows rules readers can learn. Soft magic stays mysterious. Neither is
          better.
        </p>
        <div
          role="radiogroup"
          aria-label="Hard or soft"
          className="grid grid-cols-5 gap-1 rounded-card border bg-panel p-1"
        >
          {HARDNESS.map((h, i) => (
            <button
              key={h}
              type="button"
              role="radio"
              aria-checked={hardness === h}
              onClick={() => draft.setField('hardness', h)}
              className={cn(
                'rounded-control px-2 py-2 text-sm transition-colors',
                hardness === h
                  ? 'bg-accent text-on-accent'
                  : 'text-muted hover:bg-surface hover:text-ink',
              )}
            >
              <span className="block font-medium">{h}</span>
              <span aria-hidden className="mt-1 flex justify-center gap-0.5">
                {HARDNESS.map((_, j) => (
                  <span
                    key={j}
                    className={cn(
                      'h-1 w-2 rounded-full',
                      j <= i ? 'bg-current' : 'bg-current opacity-25',
                    )}
                  />
                ))}
              </span>
            </button>
          ))}
        </div>
        {hardness && (
          <p className="mt-2 text-sm text-muted">
            {HARDNESS_HELP[hardness as keyof typeof HARDNESS_HELP]}
          </p>
        )}
      </fieldset>

      <div className="mt-8 grid grid-cols-2 gap-x-6 gap-y-5">
        {PROMPTS.map((p) => (
          <FieldRow key={p.key} label={p.label}>
            {(id) => (
              <Textarea
                id={id}
                value={str(p.key)}
                placeholder={p.placeholder}
                onChange={(e) => draft.setField(p.key, e.target.value)}
              />
            )}
          </FieldRow>
        ))}
      </div>
    </div>
  );
}
