import { create } from 'zustand';

/** Entries linked or named in the scene being edited, most-mentioned first. */
interface SceneEntitiesState {
  ids: string[];
  set: (ids: string[]) => void;
}

export const useSceneEntities = create<SceneEntitiesState>((set, get) => ({
  ids: [],
  set: (ids) => {
    const cur = get().ids;
    if (cur.length === ids.length && cur.every((id, i) => id === ids[i])) return;
    set({ ids });
  },
}));
