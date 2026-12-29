import { useQuery } from '@tanstack/react-query';
import { insightsApi } from '@/lib/api';
import type { SeasonPeriod } from '@/lib/season';

export const useRecords = (groupId: string) =>
  useQuery({
    queryKey: ['insights', 'records', groupId],
    queryFn: async () => (await insightsApi.getRecords(groupId)).data,
    enabled: !!groupId,
  });

export const useHeadToHead = (groupId: string, playerA?: string, playerB?: string) =>
  useQuery({
    queryKey: ['insights', 'h2h', groupId, playerA, playerB],
    queryFn: async () => (await insightsApi.getHeadToHead(groupId, playerA, playerB)).data,
    enabled: !!groupId,
  });

export const useForm = (groupId: string) =>
  useQuery({
    queryKey: ['insights', 'form', groupId],
    queryFn: async () => (await insightsApi.getForm(groupId)).data,
    enabled: !!groupId,
  });

/**
 * The recaps name a champion, so they are checked again on arrival like the
 * nights and the points beside them: another phone may have changed the leader.
 */
export const useSeasonRecap = (groupId: string, year: number | null) =>
  useQuery({
    queryKey: ['insights', 'season', groupId, year],
    queryFn: async () => (await insightsApi.getSeasonRecap(groupId, year!)).data,
    enabled: !!groupId && year !== null,
    staleTime: 0,
  });

/** Recap for a group-defined season rather than a calendar year. */
export const useSeasonRecapForSeason = (groupId: string, seasonId: string | null) =>
  useQuery({
    queryKey: ['insights', 'season', groupId, 'season', seasonId],
    queryFn: async () =>
      (await insightsApi.getSeasonRecapForSeason(groupId, seasonId!)).data,
    enabled: !!groupId && !!seasonId,
    staleTime: 0,
  });

/** The Poker Wrapped show for a year or a season. */
export const useWrapped = (groupId: string, period: { year?: string; seasonId?: string } = {}) =>
  useQuery({
    queryKey: ['insights', 'wrapped', groupId, period.year ?? null, period.seasonId ?? null],
    queryFn: async () => (await insightsApi.getWrapped(groupId, period)).data,
    enabled: !!groupId,
  });

/** Whichever of the two a season is. Undefined asks for nothing. */
export const usePeriodRecap = (groupId: string, period: SeasonPeriod | undefined) => {
  const byYear = useSeasonRecap(groupId, period?.year ?? null);
  const bySeason = useSeasonRecapForSeason(groupId, period?.seasonId ?? null);
  return period?.seasonId ? bySeason : byYear;
};

export const useBelt = (groupId: string) =>
  useQuery({
    queryKey: ['insights', 'belt', groupId],
    queryFn: async () => (await insightsApi.getBelt(groupId)).data,
    enabled: !!groupId,
  });

export const useAchievements = (groupId: string) =>
  useQuery({
    queryKey: ['insights', 'achievements', groupId],
    queryFn: async () => (await insightsApi.getAchievements(groupId)).data,
    enabled: !!groupId,
  });
