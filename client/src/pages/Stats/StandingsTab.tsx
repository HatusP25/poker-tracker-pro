import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarPlus, CalendarRange, RefreshCw, Trophy, Users } from 'lucide-react';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { useGroupContext } from '@/context/GroupContext';
import { useGroupAngles } from '@/hooks/useAngles';
import { usePlayersByGroup } from '@/hooks/usePlayers';
import { useSeasonPoints } from '@/hooks/useSeasonPoints';
import { useSeasonPeriods } from '@/hooks/useSeasonScope';
import { useSessionsByGroup } from '@/hooks/useSessions';
import { exportRankingsCSV } from '@/lib/export';
import { cn } from '@/lib/utils';
import { formatCount } from '@/lib/viz';
import PrizePoolCard from '@/components/prize-pool/PrizePoolCard';
import SeasonKickoff from '@/components/seasons/SeasonKickoff';
import SeasonsFailedCard from '@/components/seasons/SeasonsFailedCard';
import PodiumCard from '@/components/standings/PodiumCard';
import StandingsCardList from '@/components/standings/StandingsCardList';
import StandingsControls from '@/components/standings/StandingsControls';
import StandingsTable from '@/components/standings/StandingsTable';
import UnrankedList from '@/components/standings/UnrankedList';
import { assignStoryAngles } from '@/components/standings/angleCopy';
import {
  absentDescription,
  buildStandings,
  countSessionsInWindow,
  parseScopeValue,
  qualifyingThreshold,
  isScoped,
  scopeLabel,
  scopePhrase,
  scopeWindow,
  sortByKey,
  sortsFor,
  toLeaderboardEntries,
  type SortDirection,
  type StandingsSortKey,
} from '@/components/standings/standingsRules';

/**
 * Standings — the leaderboard, rebuilt as a board.
 *
 * What it replaces: one card containing a nine-column table where every row had
 * identical typography, the champion was marked with a 16px glyph, "Best Win"
 * printed "$0.00" for anyone whose best night still lost money, a client-side
 * sort desynchronised from the server-supplied rank column, there was no
 * minimum-nights floor, and at 375px roughly two and a half columns fitted with
 * no card fallback.
 *
 * What it is now, in order down the page:
 *   1. the controls, and one line saying exactly what the board is showing;
 *   2. a podium — the leader at display size, second and third beside them;
 *   3. the table from fourth down, cards below `sm`;
 *   4. everyone the ranking leaves out, still on the page.
 *
 * Every row, podium to bottom, carries one true sentence about that player
 * (`StoryChip`) — the point of the whole redesign, since the leaderboard is
 * read most often by the people who are not winning it.
 *
 * The numbers are computed here from the session list rather than fetched from
 * `/leaderboard`; `components/standings/standingsRules.ts` explains why, and is
 * verified field-for-field against that endpoint.
 */

/**
 * Written out rather than built as `stagger-${n}`: the stagger utilities are
 * declared in index.css inside `@layer utilities`, so Tailwind only emits the
 * ones it can find in the source. A composed class name is invisible to it.
 */
const RUNNER_UP_STAGGER = ['stagger-2', 'stagger-3'] as const;

const BoardSkeleton = () => (
  <>
    <Skeleton className="h-52 w-full rounded-lg" />
    <div className="grid gap-4 sm:grid-cols-2">
      <Skeleton className="h-40 rounded-lg" />
      <Skeleton className="h-40 rounded-lg" />
    </div>
    <Skeleton className="h-64 w-full rounded-lg" />
  </>
);

const StandingsTab = () => {
  const { selectedGroup } = useGroupContext();
  const groupId = selectedGroup?.id ?? '';
  const currency = selectedGroup?.currency;

  const { data: sessions, isLoading: loadingSessions } = useSessionsByGroup(groupId);
  const { data: players, isLoading: loadingPlayers } = usePlayersByGroup(groupId, true);
  const {
    seasons,
    periods,
    current,
    lastPlayed,
    isLoading: loadingSeasons,
    seasonsFailed,
    refetchSeasons,
  } = useSeasonPeriods(groupId);
  const { data: angles } = useGroupAngles(groupId);

  // Null follows the current season, so the board starts over on its own.
  const [picked, setPicked] = useState<string | null>(null);
  const scopeRaw = picked ?? current.value;
  // Null is whatever decides the season on screen: points or money.
  const [sort, setSort] = useState<StandingsSortKey | null>(null);
  const [direction, setDirection] = useState<SortDirection>('desc');
  const [showDetail, setShowDetail] = useState(false);
  const [qualifiedOnly, setQualifiedOnly] = useState(true);

  const scope = useMemo(() => parseScopeValue(scopeRaw, seasons), [scopeRaw, seasons]);
  const window = useMemo(() => scopeWindow(scope, new Date(), seasons), [scope, seasons]);

  const points = useSeasonPoints(scope.kind === 'season' ? scope.season : undefined);
  const table = points.data?.table;
  const shownSort = sortByKey(sort, points.decidesByPoints);

  // The floor is a fifth of the group's history *in this window*, so switching
  // to "This month" does not suddenly demand five nights nobody has played.
  const threshold = qualifyingThreshold(countSessionsInWindow(sessions, window));

  const board = useMemo(
    () =>
      buildStandings({
        sessions,
        players,
        window,
        minGames: qualifiedOnly ? threshold : 1,
        points: table,
        sort: shownSort.key,
        direction,
      }),
    [sessions, players, window, qualifiedOnly, threshold, table, shownSort.key, direction]
  );

  // The leader picks their angle first, then the board fills downwards without
  // repeating itself; unranked and absent players are last but never skipped.
  const storyAngles = useMemo(
    () =>
      assignStoryAngles(
        [...board.rows, ...board.unranked, ...board.absent].map((r) => r.playerId),
        angles?.players
      ),
    [board, angles]
  );

  const isLoading = loadingSessions || loadingPlayers || loadingSeasons;
  const podium = board.rows.slice(0, 3);
  const rest = board.rows.slice(3);
  const runnersUp = podium.slice(1);

  const handleScopeChange = (value: string) => {
    setPicked(value);
    // Every season opens on what decides it, best first; any other ordering is kept.
    if (sort === null || sort === 'balance' || sort === 'points') {
      setSort(null);
      setDirection('desc');
    }
  };

  const handleSortChange = (key: StandingsSortKey) => {
    setSort(key);
    // A new metric starts at its own natural direction — names ascending,
    // figures descending — rather than inheriting the last one.
    setDirection(sortByKey(key).defaultDirection);
  };

  if (!selectedGroup) {
    return (
      <EmptyState
        icon={Users}
        title="No group selected"
        description="Pick a group from the switcher to see its standings."
      />
    );
  }

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-9 w-full max-w-xl" />
        <BoardSkeleton />
      </div>
    );
  }

  // Nothing has been played in this window: the podium, the table and the
  // "not at the table" list would all be a way of saying that three times.
  const noNights = board.sessionCount === 0;
  const withoutPoints = points.decidesByPoints && !table;
  // The plain ranges, such as "All time", need no season.
  const withoutSeasons = seasonsFailed && !scopeRaw.startsWith('range:');

  const controls = (
    <StandingsControls
      scope={scopeRaw}
      onScopeChange={handleScopeChange}
      periods={periods}
      sorts={sortsFor(points.decidesByPoints)}
      sort={shownSort.key}
      onSortChange={handleSortChange}
      direction={direction}
      onDirectionToggle={() => setDirection((d) => (d === 'desc' ? 'asc' : 'desc'))}
      showDetail={showDetail}
      onDetailToggle={() => setShowDetail((v) => !v)}
      qualifiedOnly={qualifiedOnly}
      onQualifiedToggle={() => setQualifiedOnly((v) => !v)}
      minGames={threshold}
      onExport={() => exportRankingsCSV(toLeaderboardEntries(board.rows))}
      canExport={board.rows.length > 0 && !withoutPoints && !withoutSeasons}
    />
  );

  if (withoutSeasons) {
    return (
      <div className="space-y-6">
        {controls}
        <SeasonsFailedCard onRetry={() => refetchSeasons()} />
      </div>
    );
  }

  // The money order would name a different leader, so it never stands in.
  if (withoutPoints) {
    return (
      <div className="space-y-6">
        {controls}
        {points.isError ? (
          <Card role="alert">
            <EmptyState
              icon={Trophy}
              title="The points couldn't be loaded"
              description={`${scopeLabel(scope)} is decided by points, so there is no ranking to show without them.`}
              action={
                <Button size="sm" onClick={() => points.refetch()} disabled={points.isFetching}>
                  <RefreshCw className="h-4 w-4" />
                  Try again
                </Button>
              }
            />
          </Card>
        ) : (
          <BoardSkeleton />
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {controls}

      {/* One line that removes every ambiguity the old table had: which nights
       * are in, what the order means, and who is allowed to be ranked. */}
      <p className="-mt-3 text-label-sm text-muted-foreground">
        {scopeLabel(scope)} · {formatCount(board.sessionCount)}{' '}
        {board.sessionCount === 1 ? 'night' : 'nights'} · ranked by {board.sort.rankedBy}
        {board.direction === 'asc' && ', lowest first'}
        {qualifiedOnly && threshold > 1 && ` · ${threshold}-night minimum`}
        {/* The angles endpoint is career-wide and takes no window, so a chip on
         * a season board is a fact about the player, not about the season. Say
         * so once here rather than qualifying twenty chips — and only when
         * there are chips on the page to qualify. */}
        {isScoped(scope) && !noNights && ' · story lines are career-wide'}
      </p>

      {/* Money for a year, so only a season or year scope has one to show. */}
      {(scope.kind === 'season' || scope.kind === 'year') && (
        <PrizePoolCard groupId={groupId} window={window} currency={currency} />
      )}

      {noNights && (
        <Card>
          {/* An empty *window* is a different fact from an empty group, and
           * telling a group of two years' standing to "record a night" because
           * they have not played since Sunday is the wrong answer. */}
          {scopeRaw === current.value ? (
            <SeasonKickoff groupId={groupId} current={current} lastPlayed={lastPlayed} />
          ) : isScoped(scope) ? (
            <EmptyState
              icon={CalendarRange}
              title={`No nights ${scopePhrase(scope)}`}
              description="Pick a wider range, or a season, to see the board."
            />
          ) : (
            <EmptyState
              icon={Trophy}
              title="No standings yet"
              description="Record a night and the board fills itself in — balance, form, streaks and a line about everyone who played."
              action={
                <Link to="/entry" className={buttonVariants({ size: 'sm' })}>
                  <CalendarPlus className="h-4 w-4" />
                  Record a night
                </Link>
              }
            />
          )}
        </Card>
      )}

      {!noNights && board.rows.length === 0 && (
        <Card>
          <EmptyState
            icon={Trophy}
            title="Nobody is ranked yet"
            description={`It takes ${threshold} nights to make the board in this window. Switch to "Everyone" to see the players who have started.`}
          />
        </Card>
      )}

      {!noNights && podium.length > 0 && (
        // An actual podium once there is room for one: the leader takes the
        // tall left column and the other two stack beside them, so first place
        // is physically larger rather than merely first in a list. `xl` and not
        // `lg`, because at 1024 the runner-ups grow tall enough that the hero
        // stretched beside them is mostly empty card.
        <section
          className={cn(
            'grid gap-4',
            runnersUp.length > 0 && 'xl:grid-cols-[1.25fr_minmax(0,1fr)] xl:items-start'
          )}
        >
          <PodiumCard
            row={podium[0]}
            place={1}
            angle={storyAngles[podium[0].playerId]}
            currency={currency}
            title={board.sort.leaderLabel}
            crowned={Boolean(board.sort.canonical) && board.direction === 'desc'}
            className="animate-rise xl:h-full"
          />

          {runnersUp.length > 0 && (
            <div
              className={cn(
                'grid gap-4 xl:grid-cols-1',
                runnersUp.length > 1 && 'sm:grid-cols-2'
              )}
            >
              {runnersUp.map((row, index) => (
                <PodiumCard
                  key={row.playerId}
                  row={row}
                  place={(index + 2) as 2 | 3}
                  angle={storyAngles[row.playerId]}
                  currency={currency}
                  title={board.sort.leaderLabel}
                  crowned={false}
                  className={cn('animate-rise', RUNNER_UP_STAGGER[index])}
                />
              ))}
            </div>
          )}
        </section>
      )}

      {!noNights && rest.length > 0 && (
        <>
          <StandingsTable
            rows={rest}
            angles={storyAngles}
            currency={currency}
            byPoints={points.decidesByPoints}
            showDetail={showDetail}
            className={points.decidesByPoints ? 'hidden lg:block' : 'hidden sm:block'}
          />
          <StandingsCardList
            rows={rest}
            angles={storyAngles}
            currency={currency}
            showDetail={showDetail}
            className={points.decidesByPoints ? 'lg:hidden' : 'sm:hidden'}
          />
        </>
      )}

      {!noNights && (
        <>
          <UnrankedList
            title="Still qualifying"
            description={`Fewer than ${threshold} nights in this window`}
            rows={board.unranked}
            angles={storyAngles}
            currency={currency}
          />

          <UnrankedList
            title="Not at the table"
            description={absentDescription(scope)}
            rows={board.absent}
            angles={storyAngles}
            currency={currency}
            showFigures={false}
          />
        </>
      )}
    </div>
  );
};

export default StandingsTab;
