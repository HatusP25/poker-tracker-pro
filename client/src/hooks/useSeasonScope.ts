import { useMemo, useState } from 'react';
import { useSeasons } from '@/hooks/useSeasons';
import { useSessionsByGroup } from '@/hooks/useSessions';
import { currentPeriod, latestPlayedPeriod, listPeriods, seasonOf, type DateWindow } from '@/lib/season';

export const ALL_TIME = 'range:all';

/** The group's seasons, the one being played, and the newest one with a result in it. */
export const useSeasonPeriods = (groupId: string) => {
  const query = useSeasons(groupId);
  const { data: seasons } = query;
  const { data: sessions, isLoading: sessionsLoading } = useSessionsByGroup(groupId);

  // A tab left open over midnight on New Year moves on at its next render.
  const today = new Date().toDateString();
  const derived = useMemo(() => {
    const periods = listPeriods(seasons, sessions, new Date(today));
    const current = currentPeriod(seasons, new Date(today));
    return {
      periods,
      current,
      /** Undefined while the current season is a plain calendar year. */
      currentSeason: seasonOf(current, seasons),
      lastPlayed: latestPlayedPeriod(periods, sessions),
    };
  }, [seasons, sessions, today]);

  return {
    ...derived,
    seasons,
    sessions,
    isLoading: (!!groupId && query.isPending) || sessionsLoading,
    /**
     * The seasons never arrived; ones already in the cache still count. Every
     * year above is then a guess: a season of the group's own may cover it, and
     * points may decide it, so rank nothing by it.
     */
    seasonsFailed: query.isLoadingError,
    refetchSeasons: query.refetch,
  };
};

const EVERYTHING: DateWindow = { start: null, end: null };

/**
 * A page's season picker. Untouched, it follows the current season, so seasons
 * that load after the first render — or a new year — move the default with them.
 */
export const useSeasonScope = (groupId: string) => {
  const season = useSeasonPeriods(groupId);
  const [picked, setPicked] = useState<string | null>(null);

  const isAllTime = picked === ALL_TIME;
  const period = season.periods.find((p) => p.value === picked) ?? season.current;

  return {
    ...season,
    isAllTime,
    value: isAllTime ? ALL_TIME : period.value,
    setValue: setPicked,
    window: isAllTime ? EVERYTHING : period.window,
    /** The group's own season on screen, if the scope is one. */
    ownSeason: isAllTime ? undefined : seasonOf(period, season.seasons),
    /** Set only when the scope is a calendar year. */
    year: isAllTime ? null : period.year,
    /** The scope needs the seasons and they could not be loaded. */
    failed: season.seasonsFailed && !isAllTime,
    label: isAllTime ? 'All time' : period.label,
  };
};
