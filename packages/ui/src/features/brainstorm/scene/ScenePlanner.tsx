import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Lightbulb, PenLine, Plus } from 'lucide-react';
import { isEmptyCard, type Brainstorm, type Scene } from '@wb/core/shared';
import { post } from '@/lib/api';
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
import { Select } from '@/components/ui/Field';
import { EmptyState } from '@/components/ui/EmptyState';
import { toastError } from '@/components/ui/Toast';
import { useManuscriptLabels } from '@/features/manuscript/labels';
import { SceneCardEditor } from './SceneCardEditor';
import { ListPane } from '@/components/ui/SidePane';

/**
 * Scene cards for every scene in the binder, in order, plus loose ideas for scenes not yet
 * written. Pick one on the left, fill it in on the right.
 */
export function ScenePlanner() {
  const books = useBinder().data ?? [];
  const cards = useBrainstorms('scene');
  const create = useCreateBrainstorm();
  const labels = useManuscriptLabels();
  const [selected, setSelected] = useState<string | null>(null);
  const list = cards.data ?? [];
  const bySubject = new Map(list.filter((c) => c.subjectId).map((c) => [c.subjectId!, c]));
  const loose = list.filter((c) => !c.subjectId);
  const current = list.find((c) => c.id === selected);

  const newCard = (subjectId: string | null) =>
    create.mutate(
      { kind: 'scene', subjectId, title: subjectId ? '' : 'New scene idea' },
      { onSuccess: (c) => setSelected(c.id), onError: toastError },
    );

  const row = (
    key: string,
    label: string,
    sub: string | null,
    card?: Brainstorm<'scene'>,
    onNew?: () => void,
  ) => (
    <li key={key}>
      <button
        type="button"
        onClick={() => (card ? setSelected(card.id) : onNew?.())}
        className={cn(
          'flex w-full items-center gap-2 rounded-control px-2 py-1.5 text-left text-sm',
          card && card.id === selected ? 'bg-accent-soft' : 'hover:bg-bg',
        )}
      >
        <span className="min-w-0 flex-1">
          <span className={cn('block truncate', !card && 'text-muted')}>{label}</span>
          {sub && <span className="block truncate text-xs text-muted">{sub}</span>}
        </span>
        {card ? (
          !isEmptyCard(card.data) && (
            <span aria-label="Planned" className="size-1.5 shrink-0 rounded-full bg-accent" />
          )
        ) : (
          <span className="shrink-0 text-xs text-muted">
            <Plus className="inline size-3" /> Plan
          </span>
        )}
      </button>
    </li>
  );

  return (
    <div className="flex h-full min-h-0 max-lg:flex-col">
      <ListPane label="Scenes" className="flex w-[18rem] shrink-0 flex-col border-r bg-surface">
        <div className="min-h-0 flex-1 overflow-y-auto p-2">
          {books.map((book) => (
            <section key={book.id} className="mb-3">
              {books.length > 1 && (
                <h2 className="px-2 pt-1 pb-1 font-heading text-md">{book.title}</h2>
              )}
              {book.chapters.map((ch) => (
                <div key={ch.id} className="mb-2">
                  <h3 className="truncate px-2 pt-1 font-ui text-xs font-medium text-muted">
                    {labels.chapter.get(ch.id)}
                  </h3>
                  <ul>
                    {ch.scenes.map((s) =>
                      row(
                        s.id,
                        labels.scene.get(s.id) ?? s.title,
                        s.synopsis || null,
                        bySubject.get(s.id),
                        () => newCard(s.id),
                      ),
                    )}
                  </ul>
                </div>
              ))}
            </section>
          ))}
          <section className="mt-4 border-t pt-3">
            <div className="flex items-center justify-between px-2 max-sm:flex-wrap max-sm:gap-y-2">
              <h2 className="font-ui text-sm font-medium">Ideas for later</h2>
              <Button variant="quiet" size="sm" onClick={() => newCard(null)}>
                <Plus className="size-3.5" /> New idea
              </Button>
            </div>
            {loose.length === 0 ? (
              <p className="px-2 py-1 text-xs text-muted">
                Scenes you haven’t placed in the book yet.
              </p>
            ) : (
              <ul>{loose.map((c) => row(c.id, c.title || 'Untitled idea', null, c))}</ul>
            )}
          </section>
        </div>
      </ListPane>

      <div className="min-w-0 flex-1 overflow-y-auto px-4 sm:px-8 py-6">
        {current ? (
          <div className="mx-auto max-w-[56rem]">
            <SceneCardEditor
              key={current.id}
              card={current}
              header={<CardHeader card={current} onSelect={setSelected} />}
            />
          </div>
        ) : (
          <EmptyState title="Plan a scene">
            Pick a scene on the left to plan it, or add an idea for a scene you haven’t placed yet.
            Each card walks through what the character wants, what goes wrong, and what they decide
            next.
          </EmptyState>
        )}
      </div>
    </div>
  );
}

/** Where the card belongs: a scene to open, or a loose idea to name and place. */
function CardHeader({
  card,
  onSelect,
}: {
  card: Brainstorm<'scene'>;
  onSelect: (id: string) => void;
}) {
  const qc = useQueryClient();
  const books = useBinder().data ?? [];
  const labels = useManuscriptLabels();
  const update = useUpdateBrainstorm('scene');
  const openScene = useUi((s) => s.openScene);
  const [chapterId, setChapterId] = useState('');
  const chapters = books.flatMap((b) => b.chapters);

  if (card.subjectId) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-heading text-xl">{labels.scene.get(card.subjectId)}</h2>
          <p className="text-sm text-muted">{labels.sceneWhere.get(card.subjectId)}</p>
        </div>
        <Button size="sm" variant="secondary" onClick={() => openScene(card.subjectId)}>
          <PenLine className="size-3.5" /> Open scene
        </Button>
      </div>
    );
  }

  const place = () => {
    if (!chapterId) return;
    post<Scene>('/scenes', { chapterId, title: card.title.trim().slice(0, 200) })
      .then((scene) => {
        update.mutate({ id: card.id, subjectId: scene.id }, { onError: toastError });
        void qc.invalidateQueries({ queryKey: keys.binder });
        onSelect(card.id);
      })
      .catch(toastError);
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 text-sm text-muted">
        <Lightbulb className="size-4" /> An idea for a scene not yet in the book
      </div>
      <input
        aria-label="Idea title"
        className="w-full bg-transparent font-heading text-xl outline-none"
        defaultValue={card.title}
        placeholder="Name this idea"
        onBlur={(e) =>
          e.target.value !== card.title &&
          update.mutate({ id: card.id, title: e.target.value }, { onError: toastError })
        }
      />
      {chapters.length > 0 && (
        <div className="flex items-center gap-2">
          <Select
            aria-label="Chapter for the new scene"
            value={chapterId}
            onChange={(e) => setChapterId(e.target.value)}
            className="w-auto"
          >
            <option value="">Choose a chapter…</option>
            {books.map((b) => (
              <optgroup key={b.id} label={b.title}>
                {b.chapters.map((c) => (
                  <option key={c.id} value={c.id}>
                    {labels.chapter.get(c.id)}
                  </option>
                ))}
              </optgroup>
            ))}
          </Select>
          <Button size="sm" disabled={!chapterId} onClick={place}>
            <Plus className="size-3.5" /> Create scene there
          </Button>
        </div>
      )}
    </div>
  );
}
