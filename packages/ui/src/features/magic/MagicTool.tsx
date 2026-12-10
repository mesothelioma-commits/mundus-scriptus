import { useState } from 'react';
import { ArrowLeft, Plus } from 'lucide-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { magicApi, useMagicArchetypes, useMagicSystems } from '@/lib/queries';
import { useUi } from '@/app/store';
import { cn } from '@/lib/cn';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { FieldRow, Input } from '@/components/ui/Field';
import { Portrait } from '@/components/ui/Portrait';
import { toastError } from '@/components/ui/Toast';
import { SystemWorkspace } from './SystemWorkspace';

export function MagicTool() {
  const { magicSystemId, openMagicSystem, openTool } = useUi();
  const systems = useMagicSystems();
  const [creating, setCreating] = useState(false);

  if (magicSystemId && systems.data?.some((s) => s.id === magicSystemId)) {
    return (
      <SystemWorkspace
        key={magicSystemId}
        systemId={magicSystemId}
        onBack={() => openMagicSystem(null)}
      />
    );
  }

  return (
    <div className="h-full overflow-y-auto px-4 sm:px-10 py-5 sm:py-8">
      <Button variant="quiet" size="sm" onClick={() => openTool(null)}>
        <ArrowLeft className="size-4" /> Tools
      </Button>
      <div className="mt-2 flex items-center justify-between gap-4 max-sm:flex-wrap max-sm:gap-y-2">
        <h1 className="text-2xl sm:text-display">Magic systems</h1>
        <Button onClick={() => setCreating(true)}>
          <Plus className="size-4" /> New magic system
        </Button>
      </div>

      {systems.isPending ? null : systems.data?.length === 0 ? (
        <EmptyState
          title="No magic systems yet"
          action={<Button onClick={() => setCreating(true)}>Design a magic system</Button>}
        >
          Decide where power comes from, who can wield it, what it costs and what it can never do.
          Start from scratch or from a familiar pattern.
        </EmptyState>
      ) : (
        <ul className="mt-6 grid grid-cols-[repeat(auto-fill,minmax(18rem,1fr))] gap-4">
          {systems.data?.map((s) => (
            <li key={s.id}>
              <button
                type="button"
                onClick={() => openMagicSystem(s.id)}
                className="flex h-full w-full flex-col rounded-card border bg-surface p-5 text-left transition-colors hover:border-line-strong"
              >
                <div className="flex items-center gap-3">
                  <Portrait shape="diamond" name={s.name} />
                  <div className="min-w-0">
                    <div className="truncate font-heading text-xl">{s.name}</div>
                    <div className="text-sm text-muted">
                      {typeof s.fields.hardness === 'string'
                        ? `${s.fields.hardness} magic`
                        : 'Magic system'}
                    </div>
                  </div>
                </div>
                {s.summary && <p className="mt-3 line-clamp-3 text-sm">{s.summary}</p>}
              </button>
            </li>
          ))}
        </ul>
      )}

      <NewSystemDialog
        open={creating}
        onOpenChange={setCreating}
        onCreated={(id) => openMagicSystem(id)}
      />
    </div>
  );
}

function NewSystemDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onCreated: (id: string) => void;
}) {
  const archetypes = useMagicArchetypes();
  const qc = useQueryClient();
  const [name, setName] = useState('');
  const [archetype, setArchetype] = useState('blank');
  const create = useMutation({
    mutationFn: magicApi.createSystem,
    onSuccess: (s) => {
      void qc.invalidateQueries({ queryKey: ['magic'] });
      void qc.invalidateQueries({ queryKey: ['entries'] });
      void qc.invalidateQueries({ queryKey: ['templates'] });
      onOpenChange(false);
      setName('');
      onCreated(s.id);
    },
    onError: toastError,
  });

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="New magic system"
      width="w-[40rem]"
      footer={
        <>
          <Button variant="quiet" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={!name.trim() || create.isPending}
            onClick={() => create.mutate({ name: name.trim(), archetype })}
          >
            Create magic system
          </Button>
        </>
      }
    >
      <FieldRow label="Name">
        {(id) => (
          <Input
            id={id}
            autoFocus
            value={name}
            placeholder="The Tidewright Arts"
            onChange={(e) => setName(e.target.value)}
          />
        )}
      </FieldRow>
      <fieldset className="mt-5">
        <legend className="mb-1 text-sm font-medium">Starting point</legend>
        <p className="mb-3 text-xs text-muted">
          Archetypes add example schools, rules and sources you can rename, change or delete.
        </p>
        <div className="grid grid-cols-2 gap-3">
          {archetypes.data?.map((a) => (
            <label
              key={a.id}
              className={cn(
                'cursor-pointer rounded-card border p-3 transition-colors',
                archetype === a.id
                  ? 'border-accent bg-accent-soft'
                  : 'bg-surface hover:border-line-strong',
              )}
            >
              <input
                type="radio"
                name="archetype"
                className="sr-only"
                checked={archetype === a.id}
                onChange={() => setArchetype(a.id)}
              />
              <div className="font-medium">{a.label}</div>
              <div className="mt-0.5 text-sm text-muted">{a.description}</div>
            </label>
          ))}
        </div>
      </fieldset>
    </Dialog>
  );
}
