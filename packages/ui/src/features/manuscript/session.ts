import { create } from 'zustand';

/**
 * Words written this session (since the app opened): for each scene touched, the count when
 * first opened and the latest count. Deleting words reduces the total, but never below zero.
 */
interface SessionState {
  startedAt: number;
  baseline: Record<string, number>;
  latest: Record<string, number>;
  track: (sceneId: string, words: number) => void;
  reset: () => void;
}

export const useSession = create<SessionState>((set, get) => ({
  startedAt: Date.now(),
  baseline: {},
  latest: {},
  track: (sceneId, words) => {
    const { baseline, latest } = get();
    if (latest[sceneId] === words && sceneId in baseline) return;
    set({
      baseline: sceneId in baseline ? baseline : { ...baseline, [sceneId]: words },
      latest: { ...latest, [sceneId]: words },
    });
  },
  reset: () => set({ startedAt: Date.now(), baseline: {}, latest: {} }),
}));

export function sessionWords(s: Pick<SessionState, 'baseline' | 'latest'>): number {
  let total = 0;
  for (const [id, words] of Object.entries(s.latest)) total += words - (s.baseline[id] ?? words);
  return Math.max(0, total);
}
