import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { HostStatus, UpdateHostInput } from '@wb/core/shared';
import { del, get, isRemote, patch, put } from '@/lib/api';
import { changesKey } from '@/features/session/useLiveChanges';

export const hostKey = ['host'] as const;

/** Network sharing as the app's own window sees it (other devices can't ask). */
export function useHostStatus(opts: { live?: boolean } = {}) {
  return useQuery({
    queryKey: hostKey,
    queryFn: () => get<HostStatus>('/host'),
    enabled: !isRemote,
    // While the Network page is open, keep the device list current.
    refetchInterval: opts.live ? 5000 : false,
  });
}

function useHostMutation<T>(fn: (arg: T) => Promise<HostStatus>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (status) => {
      qc.setQueryData(hostKey, status);
      // Pages start or stop checking for other devices' changes.
      void qc.invalidateQueries({ queryKey: changesKey });
    },
  });
}

export const useUpdateHost = () =>
  useHostMutation((input: UpdateHostInput) => patch<HostStatus>('/host', input));
export const useSetHostPassword = () =>
  useHostMutation((password: string) => put<HostStatus>('/host/password', { password }));
export const useSignOutDevice = () =>
  useHostMutation((id: string) => del<HostStatus>(`/host/sessions/${encodeURIComponent(id)}`));
export const useSignOutAllDevices = () => useHostMutation(() => del<HostStatus>('/host/sessions'));
