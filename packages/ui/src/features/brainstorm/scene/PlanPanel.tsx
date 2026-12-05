import { NotebookPen } from 'lucide-react';
import { useBrainstorms, useCreateBrainstorm } from '@/lib/queries';
import { useUi } from '@/app/store';
import { Button } from '@/components/ui/Button';
import { toastError } from '@/components/ui/Toast';
import { SceneCardEditor } from './SceneCardEditor';

/** The open scene's card, beside the writing. */
export function PlanPanel() {
  const sceneId = useUi((s) => s.sceneId);
  const cards = useBrainstorms('scene');
  const create = useCreateBrainstorm();
  const card = sceneId ? cards.data?.find((c) => c.subjectId === sceneId) : undefined;

  if (!sceneId || cards.isPending) return null;
  if (!card)
    return (
      <div className="p-4 text-sm text-muted">
        <p>
          Plan this scene before (or while) you write it: what the character wants, what goes wrong,
          and what they decide next.
        </p>
        <Button
          className="mt-3"
          size="sm"
          onClick={() =>
            create.mutate({ kind: 'scene', subjectId: sceneId }, { onError: toastError })
          }
        >
          <NotebookPen className="size-3.5" /> Plan this scene
        </Button>
      </div>
    );
  return (
    <div className="p-3">
      <SceneCardEditor key={card.id} card={card} compact />
    </div>
  );
}
