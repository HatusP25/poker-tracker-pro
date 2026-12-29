import { useQuery } from '@tanstack/react-query';
import { statsApi } from '@/lib/api';
import type { Season } from '@/types';

/**
 * A points season's table, each night's points and who is hunted next, as the
 * server counted them. Asks for nothing in a money season, and hands nothing
 * back either: a season switched to money still has its points in the cache.
 *
 * Under `stats`, which every change to a night, a season or a player refreshes.
 * Always checked again on arrival, like the prize pool, because another phone
 * may have finished a night.
 */
export const useSeasonPoints = (season: Season | undefined) => {
  const decidesByPoints = season?.scoring === 'POINTS';
  const query = useQuery({
    queryKey: ['stats', 'season-points', season?.id],
    queryFn: async () => (await statsApi.getSeasonPoints(season!.id)).data,
    enabled: decidesByPoints,
    staleTime: 0,
  });

  return {
    decidesByPoints,
    data: decidesByPoints && !query.isError ? query.data : undefined,
    /** Points decide this season and they are not here yet: draw no ranking. */
    isLoading: decidesByPoints && query.isPending,
    isError: decidesByPoints && query.isError,
    isFetching: query.isFetching,
    refetch: query.refetch,
  };
};
