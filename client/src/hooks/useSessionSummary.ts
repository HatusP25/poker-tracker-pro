import { useQuery } from '@tanstack/react-query';
import { statsApi } from '@/lib/api';
import type { SessionSummary } from '@/types';

/**
 * Under `stats`, like the season's points: correcting or deleting one night can
 * change the ranks and hunt points of every night after it.
 */
export const useSessionSummary = (sessionId: string, groupId: string) => {
  return useQuery<SessionSummary>({
    queryKey: ['stats', 'session-summary', sessionId, groupId],
    queryFn: () => statsApi.getSessionSummary(sessionId, groupId).then((res) => res.data),
    enabled: !!sessionId && !!groupId,
    staleTime: 0,
  });
};
