import { useMemo, useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { TrendingUp } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  ChartFrame,
  ChartTooltip,
  axisProps,
  gridProps,
  resolveChartTheme,
} from '@/components/ui/chart';
import type { ChartTooltipProps } from '@/components/ui/chart';
import { playerColor } from '@/lib/viz';
import { parseLocalDate } from '@/lib/dateUtils';
import { inWindow } from '@/lib/season';
import { useSeasonPoints } from '@/hooks/useSeasonPoints';
import { useSeasonScope } from '@/hooks/useSeasonScope';
import PeriodSelect from '@/components/filters/PeriodSelect';
import {
  buildPointsRace,
  buildRankRace,
  floorKey,
  focusRankRace,
  raceHeadline,
  trueRankKey,
} from '../rankRace';
import StorySection from '../StorySection';
import type { Session } from '@/types';

/**
 * The Race for #1.
 *
 * Three things were wrong with this chart, none of them about the idea:
 *
 *   1. It dropped into the middle of the page as a bare card with no heading,
 *      the only module on Insights without one.
 *   2. Every line drew a dot at every point. At 1440px with twenty nights and
 *      five players that is a hundred marks over five lines, and the crossings
 *      — the entire point of a bump chart — disappeared into them.
 *   3. It counted in-progress nights (see rankRace.ts).
 *
 * The lines are also no longer equal: the current leader is drawn heavier and
 * painted last, so no crossing covers it, because "who is winning" is the
 * question the chart exists to answer.
 *
 * It draws only the current top five. A line per regular turned a
 * twelve-player group into spaghetti on a twelve-row axis; everyone else
 * collapses into a shaded "6+" band. A contender's nights down there are a
 * faint dotted line, because several of them parked on one row drew over each
 * other and only whoever was painted last showed.
 *
 * Lines are named at their right end rather than by a colour legend. The
 * palette has neighbouring purples, and matching a line to a dot by hue is
 * the step that failed. Tapping or hovering a name isolates that player.
 */

/** How many contenders get a line. */
const TOP_N = 5;

/** Longest name drawn at a line's end before it is cut. */
const LABEL_CHARS = 8;

interface RankRaceChartProps {
  groupId: string;
  sessions: Session[];
  /** The night history is still in flight — show the frame, not "no race yet". */
  loading?: boolean;
  kicker?: string;
}

const shortDate = (value: string | number): string =>
  parseLocalDate(String(value)).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

const fullDate = (value: string | number): string =>
  parseLocalDate(String(value)).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

const truncate = (name: string): string =>
  name.length > LABEL_CHARS ? `${name.slice(0, LABEL_CHARS - 1)}…` : name;

/** The player behind a series: a floor series is keyed `floor:<id>`. */
const playerIdOf = (dataKey: unknown): string => String(dataKey).replace(/^floor:/, '');

/**
 * A contender is in the payload twice on the nights both their series touch
 * the floor. List them once, and order by true rank: everyone on the floor
 * is plotted at 6, so sorting on the plotted value would order them at random.
 */
const RaceTooltip = ({ payload, ...props }: ChartTooltipProps) => {
  const seen = new Set<string>();
  const rows = (payload ?? [])
    .filter((item) => {
      const id = playerIdOf(item.dataKey);
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    })
    .map((item) => {
      const trueRank = item.payload?.[trueRankKey(playerIdOf(item.dataKey))];
      return { ...item, value: typeof trueRank === 'number' ? trueRank : item.value };
    });

  return (
    <ChartTooltip
      {...props}
      payload={rows}
      signed={false}
      sort="asc"
      labelFormatter={fullDate}
      valueFormatter={(value) => `#${value}`}
    />
  );
};

const RankRaceChart = ({ groupId, sessions, loading = false, kicker }: RankRaceChartProps) => {
  const scope = useSeasonScope(groupId);
  const { periods, value, setValue, window, label, ownSeason } = scope;
  const points = useSeasonPoints(ownSeason);
  const { decidesByPoints, data: counted } = points;
  const theme = resolveChartTheme();
  const isLoading = loading || scope.isLoading || points.isLoading;
  const race = useMemo(() => {
    // Without the seasons and the points there is no race: money would draw,
    // and headline, another one.
    const inScope = isLoading || scope.failed ? [] : sessions.filter((s) => inWindow(s.date, window));
    const full = decidesByPoints
      ? buildPointsRace(inScope, counted ?? { nights: [], table: [] })
      : buildRankRace(inScope);
    return focusRankRace(full, TOP_N);
  }, [sessions, window, decidesByPoints, counted, isLoading, scope.failed]);
  // Whose line is isolated. Hover sets it on desktop; tapping a name toggles it.
  const [activeId, setActiveId] = useState<string | null>(null);
  // playerColor is de-conflicted across the registered roster, so a line here
  // is the same colour as that player's chip, avatar and belt reign. Colouring
  // the chart's own subset instead would put a player in two colours on one
  // screen, which is what the identity layer exists to prevent.
  const colorOf = (id: string) => playerColor(id);

  const maxRank = race.floorRank ?? Math.max(race.players.length, 1);
  const rankLabel = (value: number) =>
    race.floorRank !== null && value >= race.floorRank ? `${race.floorRank}+` : `#${value}`;
  const isEmpty = race.rows.length === 0;
  const failure = scope.failed
    ? {
        title: "The seasons couldn't be loaded",
        description: 'Without them there is no telling which nights count, or what decides them.',
        retry: scope.refetchSeasons,
      }
    : points.isError
      ? {
          title: "The points couldn't be loaded",
          description: `${label} is decided by points, so there is no race to draw without them.`,
          retry: points.refetch,
        }
      : null;
  const lastIndex = race.rows.length - 1;

  const byPoints = decidesByPoints ? ' by points' : '';
  const headline = raceHeadline(race.leader, race.nights);

  // Past a dozen nights a dot per point is noise, and the crossings are what
  // this chart is for. The hover dot still lands on the exact night.
  const showDots = race.nights <= 12;

  const dimmed = (id: string) => activeId !== null && activeId !== id;

  // Painted bottom-up: the leader last, so its line sits over every crossing.
  const paintOrder = [...race.players].reverse();

  const summary = `${headline}. Current top ${race.players.length}: ${race.players
    .map((p) => `#${p.finalRank} ${p.name}`)
    .join(', ')}.`;

  const footnote =
    race.hiddenCount > 0
      ? `+${race.hiddenCount} ${race.hiddenCount === 1 ? 'other' : 'others'} below the top ${TOP_N} · tap a name to follow it`
      : 'Tap a name to follow it';

  return (
    <StorySection
      kicker={kicker}
      title="The Race for #1"
      description="Every night reshuffles the table"
      icon={TrendingUp}
      action={<PeriodSelect value={value} onChange={setValue} periods={periods} />}
    >
      <ChartFrame
        title={headline}
        description={
          race.floorRank !== null
            ? `The top ${TOP_N}${byPoints}, night by night · ${label}`
            : `Leaderboard position${byPoints} after each completed night · ${label}`
        }
        // A 360px void is a lot of room to say "nothing here yet".
        height={isEmpty && !isLoading ? 'md' : 'lg'}
        loading={isLoading}
        isEmpty={isEmpty}
        emptyIcon={TrendingUp}
        emptyTitle={failure?.title ?? "The race hasn't started"}
        emptyDescription={
          failure?.description ?? 'Log a couple of nights and the leaderboard starts moving.'
        }
        emptyAction={
          failure ? (
            <Button size="sm" onClick={() => failure.retry()} disabled={points.isFetching}>
              Try again
            </Button>
          ) : undefined
        }
        footnote={isEmpty || isLoading ? undefined : footnote}
      >
        <div role="img" aria-label={summary} className="h-full w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={race.rows}
              // Right margin holds the end-of-line names.
              margin={{ top: 12, right: 76, bottom: 0, left: 0 }}
              onMouseLeave={() => setActiveId(null)}
            >
              {/* syncWithTicks: without it Recharts also rules a line along each
               * edge of the plot area, which with the axis padding below leaves
               * two unlabelled lines floating above #1 and under #5. */}
              <CartesianGrid {...gridProps(theme)} syncWithTicks />
              {race.floorRank !== null && (
                // A band rather than another dashed rule: the gridlines are
                // dashed too, and lines parked on the row hid it entirely.
                <ReferenceArea
                  y1={race.floorRank - 0.5}
                  y2={race.floorRank + 0.2}
                  fill={theme.zero}
                  fillOpacity={0.14}
                  stroke="none"
                  ifOverflow="visible"
                />
              )}
              <XAxis
                dataKey="date"
                tickFormatter={shortDate}
                minTickGap={28}
                interval="preserveStartEnd"
                {...axisProps(theme)}
              />
              <YAxis
                reversed
                allowDecimals={false}
                domain={[1, maxRank]}
                // Air at both ends in pixels rather than by widening the domain:
                // on a bare domain the leader's line sits flush against the top
                // edge with its tick clipped, and padding the domain instead adds
                // two unlabelled gridlines at the boundaries.
                padding={{ top: 16, bottom: 16 }}
                ticks={Array.from({ length: maxRank }, (_, i) => i + 1)}
                width={30}
                tickFormatter={rankLabel}
                {...axisProps(theme)}
              />
              <Tooltip
                cursor={{ stroke: theme.zero, strokeDasharray: '3 3' }}
                content={<RaceTooltip />}
              />
              {/* Floor stretches first, under everything: "waiting below". */}
              {race.floorRank !== null &&
                paintOrder.map((player) => (
                  <Line
                    key={`floor-${player.id}`}
                    type="linear"
                    dataKey={floorKey(player.id)}
                    name={player.name}
                    stroke={colorOf(player.id)}
                    strokeWidth={1.25}
                    strokeOpacity={dimmed(player.id) ? 0.08 : 0.3}
                    strokeDasharray="2 3"
                    dot={false}
                    activeDot={false}
                    connectNulls={false}
                    legendType="none"
                    isAnimationActive
                  />
                ))}
              {paintOrder.map((player) => {
                const leading = player.finalRank === 1;
                const color = colorOf(player.id);
                const opacity = dimmed(player.id) ? 0.15 : leading ? 1 : 0.85;
                return (
                  <Line
                    key={player.id}
                    // Flat at every night, curving between: the bump-chart
                    // shape, and no overshoot past a rank the player never held.
                    type="bumpX"
                    dataKey={player.id}
                    name={player.name}
                    stroke={color}
                    strokeWidth={leading || activeId === player.id ? 3 : 1.75}
                    strokeOpacity={opacity}
                    dot={showDots ? { r: 2.5, strokeWidth: 0, fill: color, fillOpacity: opacity } : false}
                    activeDot={{ r: 4, strokeWidth: 2, stroke: theme.surface }}
                    // Gaps are the floor stretches, drawn by the series above.
                    connectNulls={false}
                    onMouseEnter={() => setActiveId(player.id)}
                    label={(props: { x?: number; y?: number; index?: number }) => {
                      if (props.index !== lastIndex || props.x === undefined || props.y === undefined) {
                        return <g key={`end-${player.id}`} />;
                      }
                      return (
                        <text
                          key={`end-${player.id}`}
                          x={props.x + 8}
                          y={props.y}
                          dominantBaseline="central"
                          fill={color}
                          fillOpacity={dimmed(player.id) ? 0.35 : 1}
                          fontSize={12}
                          fontWeight={leading ? 700 : 500}
                          style={{ cursor: 'pointer' }}
                          // Mouse only: a tap fires an enter before the click,
                          // which would select and then immediately unselect.
                          onPointerEnter={(e) => {
                            if (e.pointerType === 'mouse') setActiveId(player.id);
                          }}
                          onClick={() =>
                            setActiveId((current) => (current === player.id ? null : player.id))
                          }
                        >
                          <title>{`#${player.finalRank} ${player.name}`}</title>
                          {`#${player.finalRank} ${truncate(player.name)}`}
                        </text>
                      );
                    }}
                    isAnimationActive
                  />
                );
              })}
            </LineChart>
          </ResponsiveContainer>
        </div>
      </ChartFrame>
    </StorySection>
  );
};

export default RankRaceChart;
