import { create } from 'zustand';
import { useQueryClient } from '@tanstack/react-query';
import { draftsApi, keys } from '@/lib/queries';
import { toast, toastError } from '@/components/ui/Toast';

/**
 * The scene open in the editor, so copying a draft back can save what's being typed first
 * and then reload the editor with the restored text.
 */
interface OpenScene {
  sceneId: string | null;
  flush: (() => Promise<void>) | null;
  /** Bumped to remount the editor with fresh text. */
  epoch: number;
  register: (sceneId: string, flush: () => Promise<void>) => () => void;
  reload: () => void;
}

export const useOpenScene = create<OpenScene>()((set, get) => ({
  sceneId: null,
  flush: null,
  epoch: 0,
  register: (sceneId, flush) => {
    set({ sceneId, flush });
    return () => {
      if (get().flush === flush) set({ sceneId: null, flush: null });
    };
  },
  reload: () => set((s) => ({ epoch: s.epoch + 1 })),
}));

/** Copy a scene or chapter from a saved draft into the current draft. */
export function useRestoreFromDraft() {
  const qc = useQueryClient();
  return async (draftId: string, target: { sceneId: string } | { chapterId: string }) => {
    try {
      // Save what's being typed, so it lands in the safety draft rather than being lost.
      await useOpenScene.getState().flush?.();
      const { sceneIds, safety } = await draftsApi.restore({ id: draftId, ...target });
      for (const id of sceneIds) qc.removeQueries({ queryKey: keys.scene(id) });
      await Promise.all([
        qc.invalidateQueries({ queryKey: keys.binder }),
        qc.invalidateQueries({ queryKey: ['drafts'] }),
        qc.invalidateQueries({ queryKey: ['search'] }),
        qc.invalidateQueries({ queryKey: ['entry'] }),
        qc.invalidateQueries({ queryKey: keys.goals }),
      ]);
      const open = useOpenScene.getState();
      if (open.sceneId && sceneIds.includes(open.sceneId)) open.reload();
      toast(`Copied into the current draft. The text it replaced is saved as “${safety.name}”.`);
      return true;
    } catch (e) {
      toastError(e);
      return false;
    }
  };
}
