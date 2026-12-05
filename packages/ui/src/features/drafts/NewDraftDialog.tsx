import { useState } from 'react';
import { currentDraftNumber, type BinderBook, type DraftKind } from '@wb/core/shared';
import { draftsApi, useDraftMutation, useDrafts } from '@/lib/queries';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { FieldRow, Input, Textarea } from '@/components/ui/Field';
import { Segmented } from '@/components/ui/Segmented';
import { toast, toastError } from '@/components/ui/Toast';
import { useOpenScene } from './openScene';

/** Freeze the book as it is now: as a finished draft, or as the final version. */
export function NewDraftDialog({
  book,
  kind: initialKind,
  open,
  onOpenChange,
}: {
  book: BinderBook;
  kind: DraftKind;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const drafts = useDrafts(book.id).data ?? [];
  const n = currentDraftNumber(drafts);
  const [kind, setKind] = useState<DraftKind>(initialKind);
  const defaultName = (k: DraftKind) => (k === 'final' ? 'Final version' : `Draft ${n}`);
  const [name, setName] = useState(defaultName(initialKind));
  const [named, setNamed] = useState(false);
  const [note, setNote] = useState('');
  const create = useDraftMutation(draftsApi.create);

  const save = async () => {
    // Include whatever was typed in the last moment.
    await useOpenScene.getState().flush?.();
    create.mutate(
      { bookId: book.id, kind, name: name.trim() || defaultName(kind), note: note.trim() },
      {
        onSuccess: (d) => {
          toast(
            kind === 'final'
              ? `Saved “${d.name}”. You can export it any time.`
              : `Saved “${d.name}”. You’re now writing draft ${n + 1}.`,
          );
          onOpenChange(false);
        },
        onError: toastError,
      },
    );
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={kind === 'final' ? 'Save the final version' : 'Start a new draft'}
      description={
        kind === 'final'
          ? `Keeps a copy of ${book.title} exactly as it is now, marked as the final version. You can keep writing; this copy won’t change.`
          : `Keeps draft ${n} of ${book.title} exactly as it is now, and you carry on writing draft ${n + 1} in the same place. Nothing in the binder moves.`
      }
      footer={
        <>
          <Button variant="quiet" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button disabled={create.isPending} onClick={() => void save()}>
            {kind === 'final' ? 'Save final version' : `Save draft ${n}`}
          </Button>
        </>
      }
    >
      <Segmented
        label="Kind"
        value={kind}
        onChange={(k) => {
          setKind(k);
          if (!named) setName(defaultName(k));
        }}
        options={[
          { value: 'draft', label: 'Draft' },
          { value: 'final', label: 'Final version' },
        ]}
      />
      <FieldRow label="Name" className="mt-4">
        {(id) => (
          <Input
            id={id}
            value={name}
            autoFocus
            maxLength={120}
            onChange={(e) => {
              setName(e.target.value);
              setNamed(true);
            }}
            onKeyDown={(e) => e.key === 'Enter' && void save()}
          />
        )}
      </FieldRow>
      <FieldRow
        label="Note (optional)"
        className="mt-4"
        help="What this version is, e.g. “Sent to beta readers” or “Before the editor’s notes”."
      >
        {(id) => <Textarea id={id} value={note} onChange={(e) => setNote(e.target.value)} />}
      </FieldRow>
    </Dialog>
  );
}
