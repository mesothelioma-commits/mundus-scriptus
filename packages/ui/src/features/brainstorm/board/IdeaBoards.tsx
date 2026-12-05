import { useState } from 'react';
import { MoreHorizontal, Plus } from 'lucide-react';
import {
  useBrainstorms,
  useCreateBrainstorm,
  useDeleteBrainstorm,
  useUpdateBrainstorm,
} from '@/lib/queries';
import { useUi } from '@/app/store';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog, Dialog } from '@/components/ui/Dialog';
import { FieldRow, Input, Select } from '@/components/ui/Field';
import { EmptyState } from '@/components/ui/EmptyState';
import { Menu, MenuItem } from '@/components/ui/Menu';
import { toastError } from '@/components/ui/Toast';
import { BoardCanvas } from './BoardCanvas';

/** The world's idea boards: pick one, or start another. */
export function IdeaBoards() {
  const boards = useBrainstorms('board');
  const create = useCreateBrainstorm();
  const update = useUpdateBrainstorm('board');
  const remove = useDeleteBrainstorm('board');
  const { brainstormBoardId, openBrainstorm } = useUi();
  const [naming, setNaming] = useState<{ id: string | null; name: string } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const list = boards.data ?? [];
  const board = list.find((b) => b.id === brainstormBoardId) ?? list[0];
  const select = (id: string | null) => openBrainstorm('board', { boardId: id });

  const save = () => {
    if (!naming) return;
    const title = naming.name.trim() || 'Ideas';
    if (naming.id) update.mutate({ id: naming.id, title }, { onError: toastError });
    else
      create.mutate(
        { kind: 'board', title },
        { onSuccess: (b) => select(b.id), onError: toastError },
      );
    setNaming(null);
  };

  if (boards.isPending) return null;

  return (
    <div className="flex h-full min-h-0 flex-col">
      {board ? (
        <BoardCanvas
          key={board.id}
          board={board}
          toolbar={
            <div className="flex items-center gap-1">
              <Select
                aria-label="Board"
                value={board.id}
                onChange={(e) => select(e.target.value)}
                className="h-8 w-auto max-w-[14rem] py-0 text-sm"
              >
                {list.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.title || 'Untitled board'}
                  </option>
                ))}
              </Select>
              <Menu
                trigger={
                  <Button variant="quiet" size="icon" aria-label="Board options">
                    <MoreHorizontal className="size-4" />
                  </Button>
                }
              >
                <MenuItem onSelect={() => setNaming({ id: null, name: '' })}>New board</MenuItem>
                <MenuItem onSelect={() => setNaming({ id: board.id, name: board.title })}>
                  Rename board
                </MenuItem>
                <MenuItem danger onSelect={() => setDeleting(true)}>
                  Delete board…
                </MenuItem>
              </Menu>
            </div>
          }
        />
      ) : (
        <EmptyState
          title="An idea board"
          action={
            <Button onClick={() => setNaming({ id: null, name: 'Ideas' })}>
              <Plus className="size-4" /> Start a board
            </Button>
          }
        >
          Scatter notes, pull in characters and places from the codex, draw lines between them and
          group them. When you’re stuck, draw a spark. Good ideas can become codex entries, scenes
          or beats.
        </EmptyState>
      )}

      <Dialog
        open={!!naming}
        onOpenChange={(o) => !o && setNaming(null)}
        title={naming?.id ? 'Rename board' : 'New board'}
        footer={
          <>
            <Button variant="quiet" onClick={() => setNaming(null)}>
              Cancel
            </Button>
            <Button onClick={save}>{naming?.id ? 'Rename' : 'Create board'}</Button>
          </>
        }
      >
        <FieldRow label="Name">
          {(id) => (
            <Input
              id={id}
              autoFocus
              value={naming?.name ?? ''}
              onChange={(e) => naming && setNaming({ ...naming, name: e.target.value })}
              onKeyDown={(e) => e.key === 'Enter' && save()}
            />
          )}
        </FieldRow>
      </Dialog>
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title={`Delete “${board?.title}”?`}
        description="Every note on this board is deleted. Codex entries, scenes and beats made from its notes stay."
        confirmLabel="Delete board"
        onConfirm={() => {
          if (board)
            remove.mutate(board.id, { onError: toastError, onSuccess: () => select(null) });
          setDeleting(false);
        }}
      />
    </div>
  );
}
