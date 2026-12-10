import { useEffect, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiEvents, clientId, get } from '@/lib/api';
import { keys } from '@/lib/queries';
import { toast } from '@/components/ui/Toast';

interface Changes {
  revision: number;
  foreign: boolean;
  worldId: string | null;
  shared: boolean;
}

export const changesKey = ['changes'] as const;
const EVERY = 3000;

/**
 * While the app is shared with other devices, every page asks every few seconds whether
 * another device changed something, and refreshes what it shows if so. Scenes being written
 * are left alone: the editor keeps its text, and a save on top of changed text asks first.
 * When the app isn't shared nothing else can change the data, so it doesn't ask at all.
 */
export function useLiveChanges(shownWorldId: string | null) {
  const qc = useQueryClient();
  const seen = useRef<number | null>(null);

  const changes = useQuery({
    queryKey: changesKey,
    queryFn: () => get<Changes>(`/changes?since=${seen.current ?? 0}&client=${clientId}`),
    refetchInterval: (q) => (q.state.data?.shared ? EVERY : false),
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
    staleTime: 0,
    retry: false,
  });

  const data = changes.data;
  useEffect(() => {
    if (!data) return;
    const first = seen.current === null;
    seen.current = data.revision;
    if (first) return;
    if (data.worldId !== shownWorldId) {
      // Another device opened or closed a world: follow it.
      void qc.invalidateQueries({ queryKey: keys.current });
      void qc.invalidateQueries({ queryKey: keys.recent });
      return;
    }
    if (data.foreign) {
      void qc.invalidateQueries({
        predicate: (q) =>
          q.queryKey[0] !== 'changes' && q.queryKey[0] !== 'scene' && q.queryKey[0] !== 'session',
      });
    }
  }, [data, shownWorldId, qc]);

  // A call was refused because the world changed under it.
  useEffect(() => {
    const onWorldChanged = () => {
      toast('Another device opened a different world, so this one was closed here.');
      void qc.invalidateQueries({ queryKey: keys.current });
      void qc.invalidateQueries({ queryKey: keys.recent });
    };
    apiEvents.addEventListener('world-changed', onWorldChanged);
    return () => apiEvents.removeEventListener('world-changed', onWorldChanged);
  }, [qc]);
}
