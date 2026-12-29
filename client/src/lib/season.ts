import { parseLocalDate } from './dateUtils';
import type { Season } from '@/types';

/**
 * Which season is it?
 *
 * The answer is derived, never stored (D-013): the group's own season if one
 * covers today, otherwise the calendar year. On 1 January every competitive
 * surface therefore starts over by itself, and the old year is one pick away.
 *
 * "Today" is the viewer's clock. The server runs in UTC, which reaches the new
 * year hours before a table in the Americas does.
 */

export interface DateWindow {
  start: Date | null;
  end: Date | null;
  /** Stretches inside the window that belong to another season. */
  except?: DateWindow[];
}

export interface SeasonPeriod {
  /** `season:<id>` or `year:<yyyy>` — the picker's option value. */
  value: string;
  label: string;
  window: DateWindow;
  /** Exactly one of these is set; they are what the recap endpoint takes. */
  seasonId: string | null;
  year: number | null;
}

interface DatedNight {
  date: string;
  status?: string;
  deletedAt?: string | null;
}

/** Inclusive of the closing day: a night on 31 December belongs to that year. */
export const seasonWindow = (season: Pick<Season, 'startDate' | 'endDate'>): DateWindow => {
  const end = parseLocalDate(season.endDate);
  end.setHours(23, 59, 59, 999);
  return { start: parseLocalDate(season.startDate), end };
};

/**
 * A calendar year, without the days a season of the group's own covers: a night
 * belongs to one season (D-018). One that runs over New Year ends the year early,
 * so a past year's streaks stop there too. The server's rule is `isYearNight`.
 */
export const yearWindow = (
  year: number,
  seasons: readonly Season[] | undefined = []
): DateWindow => {
  const yearEnd = new Date(year, 11, 31, 23, 59, 59, 999);
  const except = seasons.map(seasonWindow);
  const next = except.find((w) => contains(yearEnd, w));
  return {
    start: new Date(year, 0, 1),
    end: next ? new Date(next.start!.getTime() - 1) : yearEnd,
    except,
  };
};

export const yearLabel = (year: number): string => `${year} season`;

/** The group's own season behind a period; undefined for a calendar year. */
export const seasonOf = (
  period: SeasonPeriod,
  seasons: readonly Season[] | undefined
): Season | undefined => (seasons ?? []).find((season) => season.id === period.seasonId);

/** The group's own season a night belongs to, by the night's date; undefined outside them all. */
export const seasonCovering = (
  date: string,
  seasons: readonly Season[] | undefined
): Season | undefined => (seasons ?? []).find((season) => inWindow(date, seasonWindow(season)));

/** Mid-sentence: "won the 2026 season", but "won Winter Run". */
export const periodPhrase = (period: SeasonPeriod): string =>
  period.year !== null ? `the ${period.label}` : period.label;

const customPeriod = (season: Season): SeasonPeriod => ({
  value: `season:${season.id}`,
  label: season.name,
  window: seasonWindow(season),
  seasonId: season.id,
  year: null,
});

const yearPeriod = (year: number, seasons: readonly Season[] | undefined): SeasonPeriod => ({
  value: `year:${year}`,
  label: yearLabel(year),
  window: yearWindow(year, seasons),
  seasonId: null,
  year,
});

const contains = (at: Date, { start, end, except }: DateWindow): boolean =>
  (!start || at.getTime() >= start.getTime()) &&
  (!end || at.getTime() <= end.getTime()) &&
  !except?.some((w) => contains(at, w));

/** Whether a stored session date falls in the window, by its calendar day. */
export const inWindow = (date: string, window: DateWindow): boolean =>
  contains(parseLocalDate(date), window);

export function currentPeriod(
  seasons: readonly Season[] | undefined,
  now: Date = new Date()
): SeasonPeriod {
  const custom = (seasons ?? []).find((s) => contains(now, seasonWindow(s)));
  return custom ? customPeriod(custom) : yearPeriod(now.getFullYear(), seasons);
}

/** A live night has no result yet, so it cannot open a season (D-006). */
const isPlayed = (night: DatedNight): boolean =>
  !night.deletedAt && (night.status ?? 'COMPLETED') === 'COMPLETED';

/**
 * Every season worth offering, newest first. The current one is always there,
 * even empty. A calendar year appears only if one of its nights is outside
 * every custom season; otherwise the same nights would be listed twice.
 */
export function listPeriods(
  seasons: readonly Season[] | undefined,
  sessions: readonly DatedNight[] | undefined,
  now: Date = new Date()
): SeasonPeriod[] {
  const custom = (seasons ?? []).map(customPeriod);
  const years = new Set<number>();
  for (const night of sessions ?? []) {
    if (!isPlayed(night) || custom.some((p) => inWindow(night.date, p.window))) continue;
    years.add(parseLocalDate(night.date).getFullYear());
  }

  const current = currentPeriod(seasons, now);
  if (current.year !== null) years.add(current.year);

  return [...custom, ...[...years].map((y) => yearPeriod(y, seasons))].sort(
    (a, b) => b.window.start!.getTime() - a.window.start!.getTime()
  );
}

/** The newest season with a completed night in it — what there is to look back on. */
export const latestPlayedPeriod = (
  periods: readonly SeasonPeriod[],
  sessions: readonly DatedNight[] | undefined
): SeasonPeriod | undefined =>
  periods.find((p) => (sessions ?? []).some((s) => isPlayed(s) && inWindow(s.date, p.window)));

/** Whether a season's last day is behind the viewer. */
export const isOver = (season: Pick<Season, 'endDate' | 'startDate'>, now = new Date()): boolean =>
  seasonWindow(season).end!.getTime() < now.getTime();

/**
 * What Poker Wrapped may look back on: a season of the group's own only once it
 * is over (D-021), and any calendar year with nights of its own.
 */
export const wrappablePeriods = (
  periods: readonly SeasonPeriod[],
  seasons: readonly Season[] | undefined,
  now: Date = new Date()
): SeasonPeriod[] =>
  periods.filter((period) => {
    const season = seasonOf(period, seasons);
    return !season || isOver(season, now);
  });

/**
 * The season still being played that a year stands for, once that season has
 * taken all the year's nights. That year has no Wrapped yet either.
 */
export const runningSeasonOfYear = (
  year: number,
  periods: readonly SeasonPeriod[],
  seasons: readonly Season[] | undefined,
  now: Date = new Date()
): Season | undefined =>
  periods.some((p) => p.year === year)
    ? undefined
    : (seasons ?? []).find(
        (s) => parseLocalDate(s.endDate).getFullYear() === year && !isOver(s, now)
      );

/** A player's nights inside the window, with the running total restarted at zero. */
export function pointsInWindow<
  T extends { date: string; sessionProfit: number; cumulativeProfit: number },
>(points: readonly T[], window: DateWindow): T[] {
  let total = 0;
  return points
    .filter((point) => inWindow(point.date, window))
    .map((point) => {
      total = Math.round((total + point.sessionProfit) * 100) / 100;
      return { ...point, cumulativeProfit: total };
    });
}

/** `YYYY-MM-DD` in local time, for query strings. */
export const toDateParam = (date: Date | null): string | undefined =>
  date
    ? `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
        date.getDate()
      ).padStart(2, '0')}`
    : undefined;
