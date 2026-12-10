import { useState } from 'react';
import { ArrowLeft, MoreHorizontal, Trash2, X } from 'lucide-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { HARDNESS, type MagicSystemDetail } from '@wb/core/shared';
import { magicApi, useMagicSystem } from '@/lib/queries';
import { useUi } from '@/app/store';
import { cn } from '@/lib/cn';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/Dialog';
import { Menu, MenuItem } from '@/components/ui/Menu';
import { Portrait } from '@/components/ui/Portrait';
import { toastError } from '@/components/ui/Toast';
import { EntryDetail } from '@/features/codex/EntryDetail';
import { useEntryDraft } from '@/features/codex/useEntryDraft';
import { OverviewTab } from './OverviewTab';
import { SourcesTab, RulesTab } from './ListTabs';
import { SchoolsTab } from './SchoolsTab';
import { AbilitiesTab } from './AbilitiesTab';
import { PeopleTab } from './PeopleTab';
import { ConsistencyTab, consistencyIssues } from './ConsistencyTab';
import { SidePane } from '@/components/ui/SidePane';

export type Draft = ReturnType<typeof useEntryDraft>;

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'sources', label: 'Sources of power' },
  { id: 'schools', label: 'Schools' },
  { id: 'abilities', label: 'Spells and abilities' },
  { id: 'rules', label: 'Rules and laws' },
  { id: 'people', label: 'People and places' },
  { id: 'consistency', label: 'Consistency check' },
] as const;
type Tab = (typeof TABS)[number]['id'];

export function SystemWorkspace({ systemId, onBack }: { systemId: string; onBack: () => void }) {
  const detail = useMagicSystem(systemId);
  if (detail.isPending) return <div aria-busy="true" />;
  if (detail.isError) return <div className="p-8 text-danger">{detail.error.message}</div>;
  return <Loaded detail={detail.data} onBack={onBack} />;
}

function Loaded({ detail, onBack }: { detail: MagicSystemDetail; onBack: () => void }) {
  const draft = useEntryDraft(detail.system);
  const [tab, setTab] = useState<Tab>('overview');
  const [selected, setSelected] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const qc = useQueryClient();
  const openMagicSystem = useUi((s) => s.openMagicSystem);
  const remove = useMutation({
    mutationFn: magicApi.deleteSystem,
    onSuccess: () => {
      void qc.invalidateQueries();
      openMagicSystem(null);
    },
    onError: toastError,
  });
  const issues = consistencyIssues(draft.draft, detail);
  const hardness =
    typeof draft.draft.fields.hardness === 'string' ? draft.draft.fields.hardness : null;

  return (
    <div className="flex h-full min-h-0">
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="border-b bg-surface px-4 sm:px-8 pt-4">
          <Button variant="quiet" size="sm" onClick={onBack}>
            <ArrowLeft className="size-4" /> Magic systems
          </Button>
          <div className="mt-2 flex items-center gap-4">
            <Portrait shape="diamond" name={draft.draft.name || '?'} size="3.5rem" />
            <div className="min-w-0 flex-1">
              <input
                aria-label="System name"
                value={draft.draft.name}
                onChange={(e) => draft.update({ name: e.target.value })}
                className="w-full bg-transparent font-heading text-2xl sm:text-display font-medium outline-none"
              />
              <div className="text-sm text-muted">
                {hardness ? `${hardness} magic` : 'Magic system'} with {detail.schools.length}{' '}
                schools and {detail.abilities.length} spells or abilities
                {draft.saving ? ' (saving…)' : ''}
              </div>
            </div>
            <Menu
              align="end"
              trigger={
                <Button variant="quiet" size="icon" aria-label="System options">
                  <MoreHorizontal className="size-4" />
                </Button>
              }
            >
              <MenuItem
                danger
                icon={<Trash2 className="size-4" />}
                onSelect={() => setConfirmDelete(true)}
              >
                Delete magic system
              </MenuItem>
            </Menu>
          </div>
          <nav
            aria-label="Magic system sections"
            className="mt-4 -mb-px flex gap-1 overflow-x-auto"
          >
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                aria-current={tab === t.id ? 'page' : undefined}
                className={cn(
                  'flex items-center gap-1.5 border-b-2 px-3 py-2 whitespace-nowrap transition-colors',
                  tab === t.id
                    ? 'border-accent font-medium text-ink'
                    : 'border-transparent text-muted hover:text-ink',
                )}
              >
                {t.label}
                {t.id === 'consistency' && issues.length > 0 && (
                  <span className="rounded-full bg-warning px-1.5 text-xs text-on-accent tabular-nums">
                    {issues.length}
                  </span>
                )}
              </button>
            ))}
          </nav>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {tab === 'overview' && <OverviewTab draft={draft} />}
          {tab === 'sources' && <SourcesTab draft={draft} />}
          {tab === 'schools' && (
            <SchoolsTab detail={detail} draft={draft} selected={selected} onSelect={setSelected} />
          )}
          {tab === 'abilities' && (
            <AbilitiesTab detail={detail} onSelect={setSelected} selected={selected} />
          )}
          {tab === 'rules' && <RulesTab draft={draft} />}
          {tab === 'people' && <PeopleTab detail={detail} draft={draft} />}
          {tab === 'consistency' && (
            <ConsistencyTab issues={issues} onSelect={setSelected} onTab={setTab} />
          )}
        </div>
      </div>

      {selected && (
        <SidePane
          open
          onOpenChange={(o) => !o && setSelected(null)}
          ownHeader
          title="Selected entry"
          ariaLabel="Selected entry"
          className="flex w-[26rem] shrink-0 flex-col border-l bg-panel"
        >
          <div className="flex justify-end border-b px-2 py-1.5">
            <Button
              variant="quiet"
              size="icon-sm"
              aria-label="Close"
              onClick={() => setSelected(null)}
            >
              <X className="size-4" />
            </Button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            <EntryDetail key={selected} id={selected} compact onDeleted={() => setSelected(null)} />
          </div>
        </SidePane>
      )}

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={`Delete ${detail.system.name}?`}
        description={`This deletes the system, its ${detail.schools.length} schools and ${detail.abilities.length} spells and abilities. Links to them in your manuscript become plain text.`}
        confirmLabel="Delete magic system"
        pending={remove.isPending}
        onConfirm={() => remove.mutate(detail.system.id)}
      />
    </div>
  );
}

export const HARDNESS_HELP: Record<(typeof HARDNESS)[number], string> = {
  Soft: 'Mysterious and wondrous. Readers don’t know its limits, so it can’t be relied on to solve problems.',
  'Mostly soft': 'A few known truths, a lot of mystery.',
  Balanced: 'Clear costs and limits, with room for the unexplained.',
  'Mostly hard': 'Readers know most of the rules and can anticipate clever uses.',
  Hard: 'Rules as precise as physics. Characters solve problems with it, and readers can follow every step.',
};
