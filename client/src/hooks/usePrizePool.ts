import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { prizePoolsApi } from '@/lib/api';
import type { PoolFormData } from '@/lib/prizePool';

/**
 * What each player owes the pool for one night, counted by the server.
 *
 * Keyed under the live session, so every mutation that already refreshes the
 * night (rebuys, players, ending it) refreshes these figures too. Polls only
 * while the night is live, to pick up changes made on another phone.
 */
export const useNightContributions = (sessionId: string, { live = false } = {}) =>
  useQuery({
    queryKey: ['live-session', sessionId, 'prize-pool'],
    queryFn: async () => (await prizePoolsApi.getNight(sessionId)).data,
    enabled: !!sessionId,
    staleTime: 0,
    refetchInterval: live ? 10000 : false,
  });

/**
 * Pools and their standings are keyed under the group's sessions, so whatever
 * edits, deletes or restores a night refreshes them too.
 */
const poolsKey = (groupId: string) => ['sessions', groupId, 'prize-pools'];

export const usePrizePools = (groupId: string) =>
  useQuery({
    queryKey: poolsKey(groupId),
    queryFn: async () => (await prizePoolsApi.getByGroup(groupId)).data,
    enabled: !!groupId,
    staleTime: 0,
  });

export const usePoolStanding = (groupId: string, poolId: string) =>
  useQuery({
    queryKey: [...poolsKey(groupId), poolId],
    queryFn: async () => (await prizePoolsApi.getStanding(poolId)).data,
    enabled: !!groupId && !!poolId,
    staleTime: 0,
  });

/** A pool's settings change both its standing and what a night owes it. */
const usePoolMutation = <T>(
  groupId: string,
  mutationFn: (variables: T) => Promise<unknown>,
  done: string,
  failed: string
) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: poolsKey(groupId) });
      queryClient.invalidateQueries({ queryKey: ['live-session'] });
      toast.success(done);
    },
    onError: (error: any) =>
      toast.error(error.response?.data?.message || error.response?.data?.error || failed),
  });
};

export const useCreatePrizePool = (groupId: string) =>
  usePoolMutation(
    groupId,
    (data: PoolFormData) => prizePoolsApi.create({ groupId, ...data }),
    'Prize pool created',
    'Failed to create prize pool'
  );

export const useUpdatePrizePool = (groupId: string) =>
  usePoolMutation(
    groupId,
    ({ id, data }: { id: string; data: PoolFormData }) => prizePoolsApi.update(id, data),
    'Prize pool updated',
    'Failed to update prize pool'
  );

export const useDeletePrizePool = (groupId: string) =>
  usePoolMutation(
    groupId,
    (id: string) => prizePoolsApi.delete(id),
    'Prize pool deleted',
    'Failed to delete prize pool'
  );
