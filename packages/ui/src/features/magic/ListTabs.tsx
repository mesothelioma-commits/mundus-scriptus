import type { ReactNode } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import {
  RULE_KINDS,
  SOURCE_KINDS,
  type MagicRule,
  type MagicSource,
  type RuleKind,
} from '@wb/core/shared';
import { cn } from '@/lib/cn';
import { Button } from '@/components/ui/Button';
import { FieldRow, Input, Select, Textarea } from '@/components/ui/Field';
import { EmptyState } from '@/components/ui/EmptyState';
import type { Draft } from './SystemWorkspace';

/** Edit an array stored in one of the system's fields. */
function useListField<T extends { id: string }>(draft: Draft, key: string) {
  const items = (Array.isArray(draft.draft.fields[key]) ? draft.draft.fields[key] : []) as T[];
  const set = (next: T[]) => draft.setField(key, next);
  return {
    items,
    add: (item: Omit<T, 'id'>) => set([...items, { ...item, id: crypto.randomUUID() } as T]),
    change: (id: string, patch: Partial<T>) =>
      set(items.map((x) => (x.id === id ? { ...x, ...patch } : x))),
    remove: (id: string) => set(items.filter((x) => x.id !== id)),
    move: (i: number, delta: number) => {
      const j = i + delta;
      if (j < 0 || j >= items.length) return;
      const next = [...items];
      [next[i], next[j]] = [next[j]!, next[i]!];
      set(next);
    },
  };
}

function ItemCard({
  children,
  index,
  count,
  label,
  onMove,
  onRemove,
}: {
  children: ReactNode;
  index: number;
  count: number;
  label: string;
  onMove: (delta: number) => void;
  onRemove: () => void;
}) {
  return (
    <li className="rounded-card border bg-surface p-4">
      <div className="flex gap-4">
        <div className="min-w-0 flex-1">{children}</div>
        <div className="flex flex-col">
          <Button
            variant="quiet"
            size="icon-sm"
            aria-label={`Move ${label} up`}
            disabled={index === 0}
            onClick={() => onMove(-1)}
          >
            <ArrowUp className="size-3.5" />
          </Button>
          <Button
            variant="quiet"
            size="icon-sm"
            aria-label={`Move ${label} down`}
            disabled={index === count - 1}
            onClick={() => onMove(1)}
          >
            <ArrowDown className="size-3.5" />
          </Button>
          <Button variant="quiet" size="icon-sm" aria-label={`Remove ${label}`} onClick={onRemove}>
            <Trash2 className="size-3.5" />
          </Button>
        </div>
      </div>
    </li>
  );
}

export function SourcesTab({ draft }: { draft: Draft }) {
  const list = useListField<MagicSource>(draft, 'sources');
  const add = () => list.add({ name: 'New source', kind: 'Innate', description: '', supply: '' });
  return (
    <div className="mx-auto max-w-[52rem] px-4 sm:px-8 py-6">
      <div className="mb-4 flex items-start justify-between gap-4 max-sm:flex-wrap max-sm:gap-y-2">
        <p className="max-w-[36rem] text-muted">
          Where the power is drawn from. A system can have one source or several competing ones.
        </p>
        <Button onClick={add}>
          <Plus className="size-4" /> Add source
        </Button>
      </div>
      {list.items.length === 0 ? (
        <EmptyState
          title="No sources yet"
          action={<Button onClick={add}>Add the first source</Button>}
        >
          Is the power innate, borrowed from gods, drawn from the land, stored in crystals?
        </EmptyState>
      ) : (
        <ul className="space-y-3">
          {list.items.map((s, i) => (
            <ItemCard
              key={s.id}
              index={i}
              count={list.items.length}
              label={s.name}
              onMove={(d) => list.move(i, d)}
              onRemove={() => list.remove(s.id)}
            >
              <div className="grid grid-cols-[1fr_12rem] gap-3">
                <FieldRow label="Name">
                  {(id) => (
                    <Input
                      id={id}
                      value={s.name}
                      onChange={(e) => list.change(s.id, { name: e.target.value })}
                    />
                  )}
                </FieldRow>
                <FieldRow label="Kind">
                  {(id) => (
                    <Select
                      id={id}
                      value={s.kind}
                      onChange={(e) => list.change(s.id, { kind: e.target.value })}
                    >
                      {[...new Set([...SOURCE_KINDS, s.kind])].map((k) => (
                        <option key={k}>{k}</option>
                      ))}
                    </Select>
                  )}
                </FieldRow>
                <FieldRow label="What it is" className="col-span-2">
                  {(id) => (
                    <Textarea
                      id={id}
                      value={s.description}
                      onChange={(e) => list.change(s.id, { description: e.target.value })}
                    />
                  )}
                </FieldRow>
                <FieldRow
                  label="Supply"
                  help="How it is gathered, replenished, or runs dry."
                  className="col-span-2"
                >
                  {(id) => (
                    <Input
                      id={id}
                      value={s.supply}
                      onChange={(e) => list.change(s.id, { supply: e.target.value })}
                    />
                  )}
                </FieldRow>
              </div>
            </ItemCard>
          ))}
        </ul>
      )}
    </div>
  );
}

const RULE_HELP: Record<RuleKind, string> = {
  Law: 'Absolute. Cannot be broken, only worked around.',
  Limit: 'A boundary on what the magic can reach or do.',
  Cost: 'What is always paid.',
  Taboo: 'Possible, but forbidden by people, gods or tradition.',
};

const RULE_TONE: Record<RuleKind, string> = {
  Law: 'bg-accent text-on-accent',
  Limit: 'border border-accent text-accent',
  Cost: 'border border-warning text-warning',
  Taboo: 'border border-danger text-danger',
};

export function RulesTab({ draft }: { draft: Draft }) {
  const list = useListField<MagicRule>(draft, 'rules');
  const add = (kind: RuleKind = 'Law') =>
    list.add({ kind, title: '', statement: '', consequence: '' });
  return (
    <div className="mx-auto max-w-[52rem] px-4 sm:px-8 py-6">
      <div className="mb-4 flex items-start justify-between gap-4 max-sm:flex-wrap max-sm:gap-y-2">
        <p className="max-w-[36rem] text-muted">
          The rules readers can count on. Clear rules let characters solve problems cleverly;
          breaking them should hurt.
        </p>
        <Button onClick={() => add()}>
          <Plus className="size-4" /> Add rule
        </Button>
      </div>
      {list.items.length === 0 ? (
        <EmptyState
          title="No rules yet"
          action={<Button onClick={() => add()}>Write the first rule</Button>}
        >
          Start with the one thing this magic can never do.
        </EmptyState>
      ) : (
        <ul className="space-y-3">
          {list.items.map((r, i) => (
            <ItemCard
              key={r.id}
              index={i}
              count={list.items.length}
              label={r.title || 'rule'}
              onMove={(d) => list.move(i, d)}
              onRemove={() => list.remove(r.id)}
            >
              <div className="flex items-center gap-3">
                <span
                  className={cn(
                    'rounded-control px-2 py-0.5 text-xs font-medium',
                    RULE_TONE[r.kind],
                  )}
                >
                  {r.kind}
                </span>
                <input
                  aria-label="Rule title"
                  value={r.title}
                  placeholder="Name this rule"
                  onChange={(e) => list.change(r.id, { title: e.target.value })}
                  className="min-w-0 flex-1 bg-transparent font-heading text-lg outline-none placeholder:text-muted"
                />
                <Select
                  aria-label="Kind of rule"
                  value={r.kind}
                  onChange={(e) => list.change(r.id, { kind: e.target.value as RuleKind })}
                  className="h-8 w-auto"
                >
                  {RULE_KINDS.map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </Select>
              </div>
              <p className="mt-1 text-xs text-muted">{RULE_HELP[r.kind]}</p>
              <div className="mt-3 grid gap-3">
                <FieldRow label="The rule">
                  {(id) => (
                    <Textarea
                      id={id}
                      value={r.statement}
                      placeholder="State it plainly."
                      onChange={(e) => list.change(r.id, { statement: e.target.value })}
                    />
                  )}
                </FieldRow>
                <FieldRow label="When it is broken or pushed">
                  {(id) => (
                    <Textarea
                      id={id}
                      value={r.consequence}
                      placeholder="What happens?"
                      onChange={(e) => list.change(r.id, { consequence: e.target.value })}
                    />
                  )}
                </FieldRow>
              </div>
            </ItemCard>
          ))}
        </ul>
      )}
    </div>
  );
}
