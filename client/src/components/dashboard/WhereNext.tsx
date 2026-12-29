import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { PlayerChip } from '@/components/ui/player-chip';
import { formatMoney } from '@/lib/viz/money';
import { moneySign, SIGN_TEXT_CLASS } from '@/lib/viz/sign';
import { stagger } from './stagger';
import { usePeriodRecap } from '@/hooks/useInsights';
import { formatChampionFigure, formatPoints } from '@/lib/seasonPoints';
import { periodPhrase, type SeasonPeriod } from '@/lib/season';
import type { StandingsRow } from '@/components/standings/standingsRules';

/**
 * The way out of the home screen.
 *
 * The old Dashboard reprinted the leaderboard and the sessions list in full,
 * which made it a worse copy of two pages that already existed. A home screen's
 * job is the headline; the archive lives one click away. So: who is top and by
 * how much — one line, not a table — and then four doors.
 */

interface WhereNextProps {
  groupId: string;
  /** The current season's board, exactly as the Standings tab ranks it. */
  rows: StandingsRow[];
  season: SeasonPeriod;
  lastPlayed: SeasonPeriod | undefined;
  currency?: string | null;
  loading?: boolean;
  /** What the ranking needs and could not be loaded. */
  failed?: 'points' | 'seasons';
}

const DOORS = [
  {
    to: '/stats/trends',
    label: 'Trends',
    blurb: 'The money race and the race for #1, over time.',
  },
  {
    to: '/stats/rivals',
    label: 'Rivals',
    blurb: 'Every head-to-head record in the group, one grid.',
  },
  {
    to: '/insights',
    label: 'The story',
    blurb: 'Records, the belt lineage, form and the season recap.',
  },
  {
    to: '/sessions',
    label: 'Every night',
    blurb: 'The full archive, with settlements and photos.',
  },
] as const;

/** How far first is from second, in whatever decides the season. */
const leadLine = (
  leader: StandingsRow,
  runnerUp: StandingsRow | undefined,
  currency?: string | null
): string => {
  const nights = `${leader.totalGames} ${leader.totalGames === 1 ? 'night' : 'nights'}`;
  if (!runnerUp) return `${nights} played.`;
  if (leader.points === null || runnerUp.points === null) {
    const margin = formatMoney(leader.balance - runnerUp.balance, { currency });
    return `Clear of ${runnerUp.playerName} by ${margin} across ${nights}.`;
  }
  const lead = leader.points - runnerUp.points;
  return lead === 0
    ? `Level on points with ${runnerUp.playerName} across ${nights}.`
    : `Clear of ${runnerUp.playerName} by ${formatPoints(lead)} across ${nights}.`;
};

const WhereNext = ({ groupId, rows, season, lastPlayed, currency, loading, failed }: WhereNextProps) => {
  const [leader, runnerUp] = rows;
  // Only a season nobody has played yet needs last season's champion.
  const waiting = !!lastPlayed && lastPlayed.value !== season.value;
  const { data: recap } = usePeriodRecap(groupId, waiting ? lastPlayed : undefined);
  const champion = recap?.champion;

  return (
    <section className="grid grid-cols-1 gap-4">
      <Card interactive>
        <Link to="/stats/standings" className="flex h-full flex-col p-5">
          <div className="flex items-start justify-between gap-3">
            <span className="eyebrow">Top of the table · {season.label}</span>
            <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
          </div>

          {loading ? (
            <Skeleton className="mt-4 h-9 w-40" />
          ) : failed ? (
            <p className="mt-3 text-label text-muted-foreground">
              The {failed} couldn't be loaded. Open the standings to try again.
            </p>
          ) : leader ? (
            <>
              <div className="mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <PlayerChip
                  player={{ id: leader.playerId, name: leader.playerName, nickname: leader.nickname }}
                  surface="story"
                  size="lg"
                  className="max-w-full"
                />
                {leader.points !== null && (
                  <span className="font-display text-stat leading-none tnum">
                    {formatPoints(leader.points)}
                  </span>
                )}
                <span
                  className={`font-display leading-none tnum ${
                    leader.points === null ? 'text-stat' : 'text-label font-bold'
                  } ${SIGN_TEXT_CLASS[moneySign(leader.balance)]}`}
                >
                  {formatMoney(leader.balance, { currency, signed: true })}
                </span>
              </div>
              <p className="mt-2 text-label text-muted-foreground">
                {leadLine(leader, runnerUp, currency)}
              </p>
            </>
          ) : (
            <p className="mt-3 text-label text-muted-foreground">
              {waiting
                ? `Everyone's back to zero.${
                    champion
                      ? ` ${champion.playerName} won ${periodPhrase(lastPlayed)} with ${formatChampionFigure(
                          recap,
                          currency
                        )}.`
                      : ''
                  } The next night starts the new race.`
                : 'Nobody is ranked yet. The standings fill in from the first night.'}
            </p>
          )}

          <span className="mt-auto pt-4 text-label font-semibold text-foreground">
            The full standings
          </span>
        </Link>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2">
        {DOORS.map((door, index) => (
          <Card key={door.to} interactive className={`animate-rise ${stagger(index)}`}>
            <Link to={door.to} className="flex h-full flex-col p-5">
              <div className="flex items-start justify-between gap-3">
                <span className="font-display text-label font-bold text-foreground">
                  {door.label}
                </span>
                <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
              </div>
              <p className="mt-1.5 text-label-sm text-muted-foreground">{door.blurb}</p>
            </Link>
          </Card>
        ))}
      </div>
    </section>
  );
};

export default WhereNext;
