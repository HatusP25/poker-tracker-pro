import { formatMoney } from '@/lib/viz/money';
import type { Season, SeasonRecap, SeasonScoring } from '@/types';

/**
 * How points read on screen. They are counted and ranked by the server
 * (`seasonPointsRules.ts`) and never recounted here.
 */

/** "34 pts", "4.5 pts", "1 pt". Ties share places, so halves are possible. */
export const formatPoints = (value: number): string =>
  `${value.toLocaleString('en-US', { maximumFractionDigits: 1 })} ${value === 1 ? 'pt' : 'pts'}`;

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
