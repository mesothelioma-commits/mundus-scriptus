import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { Editor } from '@tiptap/core';
import { cleanTitle, type Scene } from '@wb/core/shared';
import { draftsApi, keys } from '@/lib/queries';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog, Dialog } from '@/components/ui/Dialog';
import { toast, toastError } from '@/components/ui/Toast';
import { useOpenScene } from '@/features/drafts/openScene';
import { dropRescued, rescuedFor } from './rescue';

const when = () =>
  new Date().toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const draftName = (what: string, scene: Scene) =>
  `${what} of ${cleanTitle(scene.title) || 'a scene'}, ${when()}`.slice(0, 120);

/**
 * Another device saved different text in this scene while it was open here. Whichever
 * version the writer doesn't keep is saved as a backup draft of the book, so neither is lost.
 */
export function SceneConflictDialog({
  scene,
  bookId,
  theirs,
  overwrite,
}: {
  scene: Scene;
  bookId: string;
  theirs: Scene | null;
  overwrite: () => Promise<void>;
}) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);

  const refresh = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: keys.binder }),
      qc.invalidateQueries({ queryKey: ['drafts'] }),
      qc.invalidateQueries({ queryKey: keys.goals }),
    ]);
  };

  const keepMine = async () => {
    setBusy(true);
    try {
      const backup = await draftsApi.create({
        bookId,
        kind: 'backup',
        name: draftName('Other device’s version', scene),
      });
      await overwrite();
      await refresh();
      toast(`Kept your version. The other device’s is saved as the draft “${backup.name}”.`);
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  };

  const useTheirs = async () => {
    setBusy(true);
    try {
      // Hold on to theirs, save yours, then copy theirs back: copying back saves yours as a
      // safety draft on the way.
      const held = await draftsApi.create({
        bookId,
        kind: 'backup',
        name: draftName('Held', scene),
      });
      await overwrite();
      const { safety } = await draftsApi.restore({ id: held.id, sceneId: scene.id });
      await draftsApi.remove(held.id);
      qc.removeQueries({ queryKey: keys.scene(scene.id) });
      await refresh();
      useOpenScene.getState().reload();
      toast(`Showing the other device’s version. Yours is saved as the draft “${safety.name}”.`);
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={!!theirs}
      // It can't be dismissed: the scene can't be saved until one version is chosen.
      onOpenChange={() => {}}
      dismissable={false}
      title="This scene was changed on another device"
      description="While you were writing here, someone saved different text in this scene from another device. Choose which version to keep. The other one is saved as a backup draft of this book, so nothing is lost."
      footer={
        <>
          <Button variant="secondary" onClick={useTheirs} disabled={busy}>
            Use the other version
          </Button>
          <Button onClick={keepMine} disabled={busy}>
            Keep my version
          </Button>
        </>
      }
    />
  );
}

/** Unsaved text kept on this device when the world was switched by another device. */
export function RescuedTextBanner({
  scene,
  worldId,
  bookId,
  editor,
}: {
  scene: Scene;
  worldId: string;
  bookId: string;
  editor: Editor;
}) {
  const [rescued, setRescued] = useState(() => rescuedFor(worldId, scene.id));
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  if (!rescued) return null;

  const putBack = async () => {
    try {
      const backup = await draftsApi.create({
        bookId,
        kind: 'backup',
        name: draftName('Before putting back unsaved text', scene),
      });
      editor.commands.setContent(rescued.content as object);
      dropRescued(worldId, scene.id);
      setRescued(null);
      toast(`Put back. The text it replaced is saved as the draft “${backup.name}”.`);
    } catch (e) {
      toastError(e);
    }
  };

  const discard = () => {
    dropRescued(worldId, scene.id);
    setRescued(null);
    setConfirmDiscard(false);
  };

  return (
    <div
      role="status"
      className="flex flex-wrap items-center gap-3 border-b bg-accent-soft px-4 py-2 text-sm"
    >
      <span className="min-w-0 flex-1">
        Text you wrote here on{' '}
        {new Date(rescued.at).toLocaleString(undefined, {
          dateStyle: 'medium',
          timeStyle: 'short',
        })}{' '}
        couldn’t be saved, because another device opened a different world. It was kept on this
        device.
      </span>
      <Button size="sm" onClick={putBack}>
        Put it back
      </Button>
      <Button size="sm" variant="quiet" onClick={() => setConfirmDiscard(true)}>
        Discard
      </Button>
      <ConfirmDialog
        open={confirmDiscard}
        onOpenChange={setConfirmDiscard}
        title="Discard the unsaved text?"
        description={`${rescued.text.split(/\s+/).filter(Boolean).length} words that were never saved will be gone for good.`}
        confirmLabel="Discard text"
        onConfirm={discard}
      />
    </div>
  );
}
