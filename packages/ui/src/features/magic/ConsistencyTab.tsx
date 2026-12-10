import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import type { Entry, MagicRule, MagicSystemDetail } from '@wb/core/shared';
import { Button } from '@/components/ui/Button';

export interface Issue {
  id: string;
  message: string;
  advice: string;
  target?:
    | { kind: 'entry'; id: string }
    | { kind: 'tab'; tab: 'overview' | 'sources' | 'rules' | 'schools' | 'abilities' };
}

const has = (e: Entry, k: string) => {
  const v = e.fields[k];
  return (
    (typeof v === 'string' && v.trim() !== '') ||
    typeof v === 'number' ||
    (Array.isArray(v) && v.length > 0)
  );
};

/**
 * Gaps that tend to cause plot holes: especially for hard magic, readers notice abilities
 * without costs and powers without limits.
 */
export function consistencyIssues(system: Entry, detail: MagicSystemDetail): Issue[] {
  const issues: Issue[] = [];
  const hardness = typeof system.fields.hardness === 'string' ? system.fields.hardness : '';
  const hard = hardness === 'Hard' || hardness === 'Mostly hard' || hardness === 'Balanced';
  const rules = (Array.isArray(system.fields.rules) ? system.fields.rules : []) as MagicRule[];
  const sources = Array.isArray(system.fields.sources) ? system.fields.sources : [];

  if (!hardness)
    issues.push({
      id: 'hardness',
      message: 'Not yet decided how hard or soft this magic is.',
      advice: 'Choosing tells you how much the reader needs to know.',
      target: { kind: 'tab', tab: 'overview' },
    });
  if (!has(system, 'costs'))
    issues.push({
      id: 'costs',
      message: 'The system has no stated cost.',
      advice: 'Magic without a price tends to solve every problem. What does it take from people?',
      target: { kind: 'tab', tab: 'overview' },
    });
  if (!has(system, 'limits'))
    issues.push({
      id: 'limits',
      message: 'Nothing is said about what the magic cannot do.',
      advice: 'Limits create tension and force characters to be clever.',
      target: { kind: 'tab', tab: 'overview' },
    });
  if (sources.length === 0)
    issues.push({
      id: 'sources',
      message: 'No source of power is defined.',
      advice: 'Where the power comes from shapes who has it and why.',
      target: { kind: 'tab', tab: 'sources' },
    });
  if (hard && rules.length === 0)
    issues.push({
      id: 'rules',
      message: `This is ${hardness.toLowerCase()} magic, but it has no rules yet.`,
      advice: 'Hard magic needs rules readers can learn and rely on.',
      target: { kind: 'tab', tab: 'rules' },
    });
  for (const r of rules) {
    if (!r.statement.trim())
      issues.push({
        id: `rule-${r.id}`,
        message: `The rule “${r.title || 'Untitled'}” has no statement.`,
        advice: 'Say what the rule actually is.',
        target: { kind: 'tab', tab: 'rules' },
      });
    else if ((r.kind === 'Law' || r.kind === 'Taboo') && !r.consequence.trim())
      issues.push({
        id: `rule-c-${r.id}`,
        message: `Nothing happens when “${r.title || r.statement.slice(0, 40)}” is broken.`,
        advice: 'A rule without consequences is a suggestion.',
        target: { kind: 'tab', tab: 'rules' },
      });
  }
  if (detail.schools.length === 0)
    issues.push({
      id: 'schools',
      message: 'No schools or disciplines yet.',
      advice: 'Even one school helps organize what the magic can do.',
      target: { kind: 'tab', tab: 'schools' },
    });
  for (const s of detail.schools) {
    if (
      !detail.abilities.some((a) => a.parentId === s.id) &&
      !detail.schools.some((c) => c.parentId === s.id)
    ) {
      issues.push({
        id: `empty-${s.id}`,
        message: `${s.name} has no spells or abilities.`,
        advice: 'What can its practitioners actually do?',
        target: { kind: 'entry', id: s.id },
      });
    }
  }
  for (const a of detail.abilities) {
    if (hard && !has(a, 'cost'))
      issues.push({
        id: `cost-${a.id}`,
        message: `${a.name} has no cost.`,
        advice: 'In harder magic every working should cost something.',
        target: { kind: 'entry', id: a.id },
      });
    if (!has(a, 'effect') && !a.summary.trim())
      issues.push({
        id: `effect-${a.id}`,
        message: `${a.name} doesn’t say what it does.`,
        advice: 'Describe its effect.',
        target: { kind: 'entry', id: a.id },
      });
  }
  return issues;
}

export function ConsistencyTab({
  issues,
  onSelect,
  onTab,
}: {
  issues: Issue[];
  onSelect: (id: string) => void;
  onTab: (tab: 'overview' | 'sources' | 'rules' | 'schools' | 'abilities') => void;
}) {
  return (
    <div className="mx-auto max-w-[48rem] px-4 sm:px-8 py-6">
      <p className="mb-5 text-muted">
        Gaps that often become plot holes. Not every gap is a problem: soft magic is meant to keep
        some secrets.
      </p>
      {issues.length === 0 ? (
        <div className="flex items-center gap-3 rounded-card border border-success p-4">
          <CheckCircle2 className="size-5 text-success" aria-hidden />
          <span>No gaps found. Costs, limits, sources and rules are all accounted for.</span>
        </div>
      ) : (
        <ul className="space-y-2">
          {issues.map((i) => (
            <li key={i.id} className="flex items-start gap-3 rounded-card border bg-surface p-3">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" aria-label="Warning" />
              <div className="min-w-0 flex-1">
                <div className="font-medium">{i.message}</div>
                <div className="text-sm text-muted">{i.advice}</div>
              </div>
              {i.target && (
                <Button
                  variant="quiet"
                  size="sm"
                  onClick={() =>
                    i.target!.kind === 'entry' ? onSelect(i.target!.id) : onTab(i.target!.tab)
                  }
                >
                  Fix
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
