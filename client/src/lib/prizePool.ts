import { formatLocalDate, parseLocalDate } from './dateUtils';
import { seasonWindow, toDateParam, type DateWindow, type SeasonPeriod } from './season';
import type { PoolStanding, PrizePool } from '@/types';

/**
 * The client's side of the annual prize pool: which dates to suggest, which
 * pools a season shows, when a pool is over, what the form may send and how the
 * card's footer reads. Money, ranking and the minimum nights are the server's
 * and are never recounted here.
 *
 * "Today" is the viewer's clock, as for seasons (lib/season.ts).
 */

export interface PoolDates {
  startDate: string;
  endDate: string;
}

/** A season closer to its end than this is over as far as a new pool goes. */
const NEARLY_OVER_DAYS = 60;

/** Calendar days, counted in UTC so a clock change cannot shave one off. */
const dayNumber = (date: Date): number =>
  Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000;

/** From the day after `end`, for one year. */
const yearAfter = (end: Date): PoolDates => {
  const start = new Date(end.getFullYear(), end.getMonth(), end.getDate() + 1);
  const last = new Date(start.getFullYear() + 1, start.getMonth(), start.getDate() - 1);
  return { startDate: toDateParam(start)!, endDate: toDateParam(last)! };
};

/** The season being played, unless it ends within 60 days: then the year after it. */
export function defaultPoolDates(current: SeasonPeriod, now: Date): PoolDates {
  const start = current.window.start!;
  const end = current.window.end!;
  if (dayNumber(end) - dayNumber(now) <= NEARLY_OVER_DAYS) return yearAfter(end);
  return { startDate: toDateParam(start)!, endDate: toDateParam(end)! };
}

/** The calendar day of a stored date. */
const day = (date: string): string => date.slice(0, 10);

/** Named after the year it ends in: one from 28 Dec 2026 to 31 Dec 2027 is 2027's. */
export const poolTitle = ({ endDate }: Pick<PrizePool, 'endDate'>): string =>
  `${day(endDate).slice(0, 4)} prize pool`;

/** The default, unless a pool already holds some of those days: then after the latest pool. */
export function suggestPoolDates(
  current: SeasonPeriod,
  now: Date,
  pools: readonly Pick<PrizePool, 'startDate' | 'endDate'>[]
): PoolDates {
  const suggested = defaultPoolDates(current, now);
  const taken = pools.some(
    (p) => day(p.startDate) <= suggested.endDate && day(p.endDate) >= suggested.startDate
  );
  if (!taken) return suggested;

  const latest = pools.map((p) => day(p.endDate)).sort().at(-1)!;
  return yearAfter(parseLocalDate(latest));
}

/**
 * The pools that share at least one day with the window, oldest first. Sharing
 * is enough, so a yearly pool still shows in a season that starts late or in
 * either half of the year. Only calendar days are compared.
 */
export function poolsInWindow<T extends Pick<PrizePool, 'startDate' | 'endDate'>>(
  pools: readonly T[],
  window: DateWindow
): T[] {
  const from = toDateParam(window.start);
  const to = toDateParam(window.end);
  return pools
    .filter((p) => (!to || day(p.startDate) <= to) && (!from || day(p.endDate) >= from))
    .sort((a, b) => day(a.startDate).localeCompare(day(b.startDate)));
}

/** Which nights the pool counts, when they are not the same days as the season's. */
export function poolDatesNote(
  pool: Pick<PrizePool, 'startDate' | 'endDate'>,
  window: DateWindow
): string | null {
  const sameDays =
    day(pool.startDate) === toDateParam(window.start) &&
    day(pool.endDate) === toDateParam(window.end);
  if (sameDays) return null;
  const [from, to] = [pool.startDate, pool.endDate].map((d) => formatLocalDate(d, 'MMM dd, yyyy'));
  return `Counts the nights from ${from} to ${to}.`;
}

/** Over once the last day is, on the viewer's calendar. */
export function isPoolFinal(pool: Pick<PrizePool, 'startDate' | 'endDate'>, now: Date): boolean {
  return now.getTime() > seasonWindow(pool).end!.getTime();
}

// ---- The form ---------------------------------------------------------------

/** The form's fields as typed, so any of them can be cleared and retyped. */
export interface PoolDraft extends PoolDates {
  contribution: string;
  baseBuyIn: string;
  trophyCost: string;
  firstPct: string;
  secondPct: string;
  thirdPct: string;
}

export type PoolFormData = PoolDates &
  Pick<
    PrizePool,
    'contribution' | 'baseBuyIn' | 'trophyCost' | 'firstPct' | 'secondPct' | 'thirdPct'
  >;

const amount = (text: string): number => (text.trim() === '' ? NaN : Number(text));

const isWholeCents = (value: number): boolean =>
  Number.isFinite(value) && Math.abs(value * 100 - Math.round(value * 100)) < 1e-7;

/** Either what to send, or the first thing wrong with it. The server checks again. */
export function readPoolForm(
  draft: PoolDraft
): { data: PoolFormData; error?: undefined } | { data?: undefined; error: string } {
  const { startDate, endDate } = draft;
  if (!startDate || !endDate) return { error: 'Pick a start date and an end date.' };
  if (endDate < startDate) return { error: "The end date can't be before the start date." };

  const contribution = amount(draft.contribution);
  if (!isWholeCents(contribution) || contribution < 0.01) {
    return { error: '"Add" must be at least one cent, in whole cents.' };
  }
  const baseBuyIn = amount(draft.baseBuyIn);
  if (!isWholeCents(baseBuyIn) || baseBuyIn < 0.01) {
    return { error: '"For every" must be at least one cent, in whole cents.' };
  }
  const trophyCost = amount(draft.trophyCost);
  if (!isWholeCents(trophyCost) || trophyCost < 0) {
    return { error: 'Trophy cost must be zero or more, in whole cents.' };
  }

  const firstPct = amount(draft.firstPct);
  const secondPct = amount(draft.secondPct);
  const thirdPct = amount(draft.thirdPct);
  const split = [firstPct, secondPct, thirdPct];
  if (
    !split.every((pct) => Number.isInteger(pct) && pct >= 0) ||
    firstPct + secondPct + thirdPct !== 100
  ) {
    return { error: 'The split must be whole percentages adding up to 100.' };
  }

  return {
    data: {
      startDate,
      endDate,
      contribution,
      baseBuyIn,
      trophyCost,
      firstPct,
      secondPct,
      thirdPct,
    },
  };
}

// ---- The card ---------------------------------------------------------------

const NAMED_SHORT = 3;

/** What it takes to be paid, and who is not there yet. */
export function poolFooter({
  nights,
  minNights,
  short,
}: Pick<PoolStanding, 'nights' | 'minNights' | 'short'>): string {
  const needs = `Needs ${minNights} of ${nights} ${nights === 1 ? 'night' : 'nights'}`;
  if (short.length === 0) return needs;

  const named = short
    .slice(0, NAMED_SHORT)
    .map((row) => `${row.playerName} is ${row.nightsShort} short`)
    .join(', ');
  const others = short.length - NAMED_SHORT;
  return `${needs} · ${named}${others > 0 ? ` and ${others} more` : ''}`;
}
