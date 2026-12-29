import { formatMoney } from '@/lib/viz/money';
import type {
  PlayerNightPoints,
  Season,
  SeasonPoints,
  SeasonRecap,
  SeasonScoring,
  Session,
} from '@/types';

/**
 * How points read on screen. They are counted and ranked by the server
 * (`seasonPointsRules.ts`) and never recounted here.
 */

/** "34 pts", "4.5 pts", "1 pt". Ties share places, so halves are possible. */
export const formatPoints = (value: number): string =>
  `${value.toLocaleString('en-US', { maximumFractionDigits: 1 })} ${value === 1 ? 'pt' : 'pts'}`;

/** What one night earned: "5 pts", or "4 + 1 hunt" for finishing above the leader. */
export const formatNightPoints = ({ placePoints, huntPoints, points }: PlayerNightPoints): string =>
  huntPoints > 0 ? `${placePoints} + ${huntPoints} hunt` : formatPoints(points);

type NightOrder = Pick<Session, 'id' | 'date' | 'createdAt'>;

/** The order the server counts nights in: date, then creation, then id. */
const isBefore = (a: NightOrder, b: NightOrder): boolean =>
  (a.date.localeCompare(b.date) ||
    a.createdAt.localeCompare(b.createdAt) ||
    a.id.localeCompare(b.id)) < 0;

/**
 * Who is hunted on a night still being played: the season's leader, if they are
 * at this table. The server answers for the night after the last one counted,
 * so once a later night is in, its answer is no longer about this one.
 */
export const huntedOn = (
  night: NightOrder & { entries?: { playerId: string }[] },
  points: SeasonPoints | undefined,
  sessions: readonly NightOrder[] | undefined
): SeasonPoints['hunted'] => {
  if (!points?.hunted) return null;
  const { hunted, table, nights } = points;
  const lastCounted = sessions?.find((s) => s.id === nights[nights.length - 1]?.sessionId);
  const applies =
    !!lastCounted &&
    isBefore(lastCounted, night) &&
    !!night.entries?.some((entry) => entry.playerId === hunted.playerId) &&
    !!table.find((row) => row.playerId === hunted.playerId)?.isActive;
  return applies ? hunted : null;
};

/** The same rules everywhere they are explained. */
export const POINTS_RULES =
  'First earns a point for every player at the table, each place below one fewer. ' +
  'From night 11, finish above the season leader for 1 extra.';

export const SCORING_LABEL: Record<SeasonScoring, string> = { POINTS: 'Points', MONEY: 'Money' };

/** What a new season is offered: the choice of the season that starts last. */
export const proposedScoring = (
  seasons: readonly Pick<Season, 'startDate' | 'scoring'>[]
): SeasonScoring =>
  [...seasons].sort((a, b) => b.startDate.localeCompare(a.startDate))[0]?.scoring ?? 'MONEY';

/** What a recap's champion won with: "34 pts", or "+$34" when money decided it. */
export const formatChampionFigure = (
  { scoring, champion }: Pick<SeasonRecap, 'scoring' | 'champion'>,
  currency?: string | null
): string => {
  const value = champion?.value ?? 0;
  return scoring === 'POINTS' ? formatPoints(value) : formatMoney(value, { currency, signed: true });
};
