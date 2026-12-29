import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { seasonsApi } from '@/lib/api';
import type { SeasonScoring } from '@/types';

/**
 * Group-defined seasons. A group with none simply gets an empty list, and every
 * season-aware view falls back to calendar years.
 *
 * Always checked again on arrival, like the nights, the points and the prize
 * pool: another phone may have changed any of them, and one page must not rank
 * by the old season and the new points.
 */

export const useSeasons = (groupId: string) =>
  useQuery({
    queryKey: ['seasons', groupId],
    queryFn: async () => (await seasonsApi.getByGroup(groupId)).data,
    enabled: !!groupId,
    staleTime: 0,
  });

export const useCurrentSeason = (groupId: string) =>
  useQuery({
    queryKey: ['seasons', 'current', groupId],
    queryFn: async () => (await seasonsApi.getCurrent(groupId)).data,
    enabled: !!groupId,
  });

/**
 * Season changes shift what every recap and every year covers, and what decides
 * the prize pool and a night's ranking changes, so invalidate those too.
 */
const invalidate = (queryClient: ReturnType<typeof useQueryClient>, groupId: string) => {
  queryClient.invalidateQueries({ queryKey: ['seasons', groupId] });
  queryClient.invalidateQueries({ queryKey: ['seasons', 'current', groupId] });
  queryClient.invalidateQueries({ queryKey: ['insights'] });
  queryClient.invalidateQueries({ queryKey: ['stats'] });
  queryClient.invalidateQueries({ queryKey: ['sessions', groupId, 'prize-pools'] });
};

const errorMessage = (error: any, fallback: string) =>
  error.response?.data?.message || error.response?.data?.error || fallback;

export const useCreateSeason = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: {
      groupId: string;
      name: string;
      startDate: string;
      endDate: string;
      scoring: SeasonScoring;
    }) => seasonsApi.create(data),
    onSuccess: (_, variables) => {
      invalidate(queryClient, variables.groupId);
      toast.success('Season created');
    },
    onError: (error: any) => toast.error(errorMessage(error, 'Failed to create season')),
  });
};

export const useUpdateSeason = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      id,
      data,
    }: {
      id: string;
      groupId: string;
      data: { name?: string; startDate?: string; endDate?: string; scoring?: SeasonScoring };
    }) => seasonsApi.update(id, data),
    onSuccess: (_, variables) => {
      invalidate(queryClient, variables.groupId);
      toast.success('Season updated');
    },
    onError: (error: any) => toast.error(errorMessage(error, 'Failed to update season')),
  });
};

export const useDeleteSeason = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id }: { id: string; groupId: string }) => seasonsApi.delete(id),
    onSuccess: (_, variables) => {
      invalidate(queryClient, variables.groupId);
      toast.success('Season removed');
    },
    onError: (error: any) => toast.error(errorMessage(error, 'Failed to remove season')),
  });
};
