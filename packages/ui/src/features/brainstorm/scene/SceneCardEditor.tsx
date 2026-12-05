import { useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { FileText, Trash2 } from 'lucide-react';
import {
  cardSynopsis,
  type Brainstorm,
  type SceneCard,
  type Scene,
  type SceneMeta,
} from '@wb/core/shared';
import { patch } from '@/lib/api';
import {
  keys,
  useBinder,
  useDeleteBrainstorm,
  useEntries,
  useUpdateBrainstorm,
} from '@/lib/queries';
import { cn } from '@/lib/cn';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/Dialog';
import { toast, toastError } from '@/components/ui/Toast';
import { AutoText } from '../AutoText';
import { EntryChips, EntrySlot } from '../EntrySlots';

const SCENE_STEPS: { key: keyof SceneCard; label: string; hint: string }[] = [
  { key: 'goal', label: 'Goal', hint: 'What does the POV character want in this scene?' },
  { key: 'conflict', label: 'Conflict', hint: 'What stands in the way?' },
  { key: 'disaster', label: 'Disaster', hint: 'How does it go wrong, or worse than hoped?' },
];
const SEQUEL_STEPS: { key: keyof SceneCard; label: string; hint: string }[] = [
  { key: 'reaction', label: 'Reaction', hint: 'How do they feel about what just happened?' },
  { key: 'dilemma', label: 'Dilemma', hint: 'What are the options, all of them bad?' },
  { key: 'decision', label: 'Decision', hint: 'What do they choose to do next?' },
];

/** Write a scene's synopsis and keep the open editor and the binder in step. */
export function useWriteSynopsis() {
  const qc = useQueryClient();
  return (sceneId: string, synopsis: string) =>
    patch<Scene>(`/scenes/${sceneId}`, { synopsis }).then((s) => {
      qc.setQueryData<Scene>(keys.scene(sceneId), (old) =>
        old ? { ...old, ...s, content: old.content } : old,
      );
      void qc.invalidateQueries({ queryKey: keys.binder });
    });
}

/**
 * A scene card: goal, conflict and disaster, then reaction, dilemma and decision (after
 * Dwight Swain's scene and sequel), with who is there, where, what is at stake and which
 * value changes. `compact` lays it out in one column for the side panel.
 */
export function SceneCardEditor({
  card,
  compact,
  header,
}: {
  card: Brainstorm<'scene'>;
  compact?: boolean;
  header?: ReactNode;
}) {
  const update = useUpdateBrainstorm('scene');
  const remove = useDeleteBrainstorm('scene');
  const entries = useEntries().data ?? [];
  const books = useBinder().data ?? [];
  const writeSynopsis = useWriteSynopsis();
  const [replacing, setReplacing] = useState<{ scene: SceneMeta; text: string } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const d = card.data;

  const set = (dataPatch: Partial<SceneCard>) =>
    update.mutate({ id: card.id, dataPatch }, { onError: toastError });

  const scene = card.subjectId
    ? books.flatMap((b) => b.chapters.flatMap((c) => c.scenes)).find((s) => s.id === card.subjectId)
    : undefined;

  const synopsis = () => cardSynopsis(d, (id) => entries.find((e) => e.id === id)?.name);
  const sendSynopsis = () => {
    if (!scene) return;
    const text = synopsis();
    if (!text) {
      toast('Fill in the card first.');
      return;
    }
    if (scene.synopsis.trim() && scene.synopsis.trim() !== text) setReplacing({ scene, text });
    else
      writeSynopsis(scene.id, text)
        .then(() => toast('Synopsis written'))
        .catch(toastError);
  };

  const steps = (title: string, list: typeof SCENE_STEPS) => (
    <section>
      <h3 className="mb-2 font-ui text-sm font-medium text-muted">{title}</h3>
      <div className="space-y-3">
        {list.map((s) => (
          <label key={s.key} className="block">
            <span className="mb-1 block text-sm font-medium">{s.label}</span>
            <AutoText
              aria-label={s.label}
              placeholder={s.hint}
              value={d[s.key] as string}
              onSave={(v) => set({ [s.key]: v })}
            />
          </label>
        ))}
      </div>
    </section>
  );

  return (
    <div className="space-y-5">
      {header}
      <div className={cn('grid gap-5', compact ? 'grid-cols-1' : 'grid-cols-2')}>
        {steps('Scene', SCENE_STEPS)}
        {steps('Sequel', SEQUEL_STEPS)}
      </div>

      <div className={cn('grid gap-x-5 gap-y-3', compact ? 'grid-cols-1' : 'grid-cols-2')}>
        <div>
          <span className="mb-1 block text-sm font-medium">Point of view</span>
          <EntrySlot
            label="point of view"
            type="character"
            value={d.pov}
            onChange={(pov) => set({ pov })}
          />
        </div>
        <div>
          <span className="mb-1 block text-sm font-medium">Setting</span>
          <EntrySlot label="setting" value={d.setting} onChange={(setting) => set({ setting })} />
        </div>
        <div className={compact ? '' : 'col-span-2'}>
          <span className="mb-1 block text-sm font-medium">Also there</span>
          <EntryChips
            label="also there"
            value={d.present}
            onChange={(present) => set({ present })}
          />
        </div>
        <label className="block">
          <span className="mb-1 block text-sm font-medium">Stakes</span>
          <AutoText
            aria-label="Stakes"
            placeholder="What is lost if this goes badly?"
            value={d.stakes}
            onSave={(stakes) => set({ stakes })}
          />
        </label>
        <div>
          <span className="mb-1 block text-sm font-medium">Value shift</span>
          <div className="flex items-center gap-2">
            <ValueSign
              label="Value at the start"
              value={d.valueStart}
              onChange={(valueStart) => set({ valueStart })}
            />
            <AutoText
              multiline={false}
              aria-label="Value at stake"
              placeholder="trust, safety, hope…"
              value={d.value}
              onSave={(value) => set({ value })}
              className="flex-1"
            />
            <ValueSign
              label="Value at the end"
              value={d.valueEnd}
              onChange={(valueEnd) => set({ valueEnd })}
            />
          </div>
          <p className="mt-1 text-xs text-muted">
            A scene that matters changes something: from + to −, or − to +.
          </p>
        </div>
        <label className={cn('block', compact ? '' : 'col-span-2')}>
          <span className="mb-1 block text-sm font-medium">Notes</span>
          <AutoText aria-label="Notes" value={d.notes} onSave={(notes) => set({ notes })} />
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t pt-3">
        {scene && (
          <Button size="sm" variant="secondary" onClick={sendSynopsis}>
            <FileText className="size-3.5" /> Write synopsis
          </Button>
        )}
        <Button size="sm" variant="quiet" onClick={() => setDeleting(true)}>
          <Trash2 className="size-3.5" /> Delete card
        </Button>
      </div>

      <ConfirmDialog
        open={!!replacing}
        onOpenChange={(o) => !o && setReplacing(null)}
        title="Replace the synopsis?"
        description={
          <>
            The scene already has a synopsis: “{replacing?.scene.synopsis}”. Replace it with the one
            from this card?
          </>
        }
        confirmLabel="Replace synopsis"
        onConfirm={() => {
          if (replacing)
            writeSynopsis(replacing.scene.id, replacing.text)
              .then(() => toast('Synopsis written'))
              .catch(toastError);
          setReplacing(null);
        }}
      />
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title="Delete this scene card?"
        description="The card’s notes are deleted. The scene itself, if any, is not touched."
        confirmLabel="Delete card"
        onConfirm={() => {
          remove.mutate(card.id, { onError: toastError });
          setDeleting(false);
        }}
      />
    </div>
  );
}

function ValueSign({
  label,
  value,
  onChange,
}: {
  label: string;
  value: '' | '+' | '-';
  onChange: (v: '' | '+' | '-') => void;
}) {
  const next = value === '' ? '+' : value === '+' ? '-' : '';
  return (
    <button
      type="button"
      aria-label={`${label}: ${value === '+' ? 'positive' : value === '-' ? 'negative' : 'not set'}`}
      title="Click to switch between +, − and unset"
      onClick={() => onChange(next)}
      className={cn(
        'flex size-9 shrink-0 items-center justify-center rounded-control border font-heading text-lg',
        value === '+' && 'border-success/50 bg-success/15 text-success',
        value === '-' && 'border-danger/50 bg-danger/15 text-danger',
        value === '' && 'bg-surface text-muted',
      )}
    >
      {value === '-' ? '−' : value === '+' ? '+' : '·'}
    </button>
  );
}
