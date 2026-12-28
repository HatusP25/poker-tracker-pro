import { useQuery } from '@tanstack/react-query';
import { prizePoolsApi } from '@/lib/api';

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
