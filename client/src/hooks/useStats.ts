import { useQuery } from '@tanstack/react-query';
import { statsApi } from '@/lib/api';
import { toDateParam, type SeasonPeriod } from '@/lib/season';
import type { LeaderboardTimeframe } from '@/types';

/**
 * Career figures, or one season's. A calendar year goes by name, because the
 * server leaves out the nights another season covers; dates alone could not say so.
 */
export const usePlayerStats = (
  playerId: string,
  period?: Pick<SeasonPeriod, 'window' | 'year'>
) => {
  const year = period?.year ?? undefined;
  const from = year ? undefined : toDateParam(period?.window.start ?? null);
  const to = year ? undefined : toDateParam(period?.window.end ?? null);
  return useQuery({
    queryKey: ['stats', 'player', playerId, from, to, year],
    queryFn: async () => {
      const response = await statsApi.getPlayerStats(playerId, { from, to, year });
      return response.data;
    },
    enabled: !!playerId,
    // Shown beside the season's points, which are always checked again.
    staleTime: 0,
  });
};

export const useLeaderboard = (
  groupId: string,
  minGames?: number,
  timeframe: LeaderboardTimeframe = 'all'
) => {
  return useQuery({
    queryKey: ['stats', 'leaderboard', groupId, minGames, timeframe],
    queryFn: async () => {
      const response = await statsApi.getLeaderboard(groupId, minGames, timeframe);
      return response.data;
    },
    enabled: !!groupId,
  });
};

export const useDashboardStats = (groupId: string) => {
  return useQuery({
    queryKey: ['stats', 'dashboard', groupId],
    queryFn: async () => {
      const response = await statsApi.getDashboard(groupId);
      return response.data;
    },
    enabled: !!groupId,
  });
};


export const usePlayerStreaks = (groupId: string) => {
  return useQuery({
    queryKey: ['stats', 'streaks', groupId],
    queryFn: async () => {
      const response = await statsApi.getPlayerStreaks(groupId);
      return response.data;
    },
    enabled: !!groupId,
  });
};


export const usePlayerPerformanceTrend = (playerId: string) => {
  return useQuery({
    queryKey: ['stats', 'performance-trend', playerId],
    queryFn: async () => {
      const response = await statsApi.getPlayerPerformanceTrend(playerId);
      return response.data;
    },
    enabled: !!playerId,
  });
};
