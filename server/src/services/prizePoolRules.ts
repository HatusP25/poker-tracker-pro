import { comparePoints, type PointsRow } from './seasonPointsRules';
import type { SeasonScoring } from './seasonRules';

/**
 * Pure rules for the annual prize pool: every base amount bought in adds a
 * fixed contribution, paid on top of it, and the year's top three share what has collected.
 *
 * Nothing here is stored — the figures are recounted from saved nights, so a
 * corrected night corrects the pool. Money is worked in whole cents and returned
 * in currency units.
 *
 * Callers pass only completed, non-deleted nights within the pool's dates.
 */

export interface PoolTerms {
  contribution: number;
  baseBuyIn: number;
  trophyCost: number;
  firstPct: number;
  secondPct: number;
  thirdPct: number;
}

export interface PoolEntryRow {
  playerId: string;
  playerName: string;
  isActive: boolean;
  buyIn: number;
  cashOut: number;
}

export interface PoolNightRow {
  sessionId: string;
  entries: PoolEntryRow[];
}

export interface PlayerContribution {
  playerId: string;
  playerName: string;
  buyIns: number;
  amount: number;
}

export interface NightContributions {
  total: number;
  players: PlayerContribution[];
}

/** What a player has put into the pool so far. */
export interface PoolContributor {
  playerId: string;
  playerName: string;
  amount: number;
  /** Dollars bought in over the pool's nights, rebuys included. */
  boughtIn: number;
}

export interface PoolRow {
  playerId: string;
  playerName: string;
  /** Null when money decides. */
  points: number | null;
  balance: number;
  nights: number;
  nightsShort: number;
  place: number | null;
  prize: number;
}

export interface PoolStanding {
  /** What ranks the players. */
  scoring: SeasonScoring;
  total: number;
  prizeMoney: number;
  unassigned: number;
  nights: number;
  minNights: number;
  ranked: PoolRow[];
  short: PoolRow[];
  /** Everyone who has paid in, most first. Adds up to `total`. */
  contributions: PoolContributor[];
}

const toCents = (amount: number): number => Math.round(amount * 100);
const fromCents = (cents: number): number => cents / 100;

/**
 * How many buy-ins a player paid for on one night: their total, rebuys included,
 * in base amounts. Part of one counts as a whole one, and nobody pays for less
 * than one.
 */
export function countBuyIns(buyIn: number, baseBuyIn: number): number {
  return Math.max(1, Math.ceil(toCents(buyIn) / toCents(baseBuyIn)));
}

/** What each player owes the pool for one night. */
export function nightContributions(night: PoolNightRow, terms: PoolTerms): NightContributions {
  const contributionCents = toCents(terms.contribution);
  let totalCents = 0;

  const players = night.entries.map(({ playerId, playerName, buyIn }) => {
    const buyIns = countBuyIns(buyIn, terms.baseBuyIn);
    const cents = buyIns * contributionCents;
    totalCents += cents;
    return { playerId, playerName, buyIns, amount: fromCents(cents) };
  });

  return { total: fromCents(totalCents), players };
}

/** A third of the nights played, rounded up, and never fewer than one. */
export function minimumNights(nights: number): number {
  return Math.max(1, Math.ceil(nights / 3));
}

interface PlayerTotal {
  playerId: string;
  playerName: string;
  cents: number;
  nights: number;
}

/** Active players' net balance (in cents) and nights played. */
function playerTotals(nights: PoolNightRow[]): PlayerTotal[] {
  const totals = new Map<string, PlayerTotal>();

  for (const night of nights) {
    for (const entry of night.entries) {
      if (!entry.isActive) continue;
      const { playerId, playerName } = entry;
      const row = totals.get(playerId) ?? { playerId, playerName, cents: 0, nights: 0 };
      row.cents += toCents(entry.cashOut - entry.buyIn);
      row.nights += 1;
      totals.set(playerId, row);
    }
  }

  return [...totals.values()];
}

/**
 * Each player's part of the pool. Deactivated players stay in: their money did,
 * and without them the list would not add up to the total.
 */
function contributors(nights: PoolNightRow[], terms: PoolTerms): PoolContributor[] {
  const contributionCents = toCents(terms.contribution);
  const totals = new Map<string, { playerName: string; cents: number; boughtInCents: number }>();

  for (const night of nights) {
    for (const { playerId, playerName, buyIn } of night.entries) {
      const row = totals.get(playerId) ?? { playerName, cents: 0, boughtInCents: 0 };
      row.cents += countBuyIns(buyIn, terms.baseBuyIn) * contributionCents;
      row.boughtInCents += toCents(buyIn);
      totals.set(playerId, row);
    }
  }

  return [...totals]
    .sort(([, a], [, b]) => b.cents - a.cents || a.playerName.localeCompare(b.playerName))
    .map(([playerId, row]) => ({
      playerId,
      playerName: row.playerName,
      amount: fromCents(row.cents),
      boughtIn: fromCents(row.boughtInCents),
    }));
}

/** First, second and third prize in cents. First takes whatever rounding leaves over. */
function prizesByPlace(prizeCents: number, terms: PoolTerms): number[] {
  const second = Math.floor((prizeCents * terms.secondPct) / 100);
  const third = Math.floor((prizeCents * terms.thirdPct) / 100);
  return [prizeCents - second - third, second, third];
}

/**
 * Each ranked player's place and prize. Players who are level take consecutive
 * places and split those places' prizes; spare cents go one each in name order.
 */
function awardPlaces<T>(players: T[], prizes: number[], level: (a: T, b: T) => boolean) {
  const awards: { place: number; cents: number }[] = [];

  for (let start = 0; start < players.length; ) {
    let end = start + 1;
    while (end < players.length && level(players[end], players[start])) end++;

    const tied = end - start;
    const shared = prizes.slice(start, end).reduce((sum, cents) => sum + cents, 0);
    for (let i = 0; i < tied; i++) {
      const spare = i < shared % tied ? 1 : 0;
      awards.push({ place: start + 1, cents: Math.floor(shared / tied) + spare });
    }
    start = end;
  }

  return awards;
}

/**
 * The pool as it stands: what has collected, and who would win it today. Money
 * ranks the players unless given a points table, counted over the same nights.
 */
export function computePoolStanding(
  nights: PoolNightRow[],
  terms: PoolTerms,
  pointsTable: PointsRow[] | null = null
): PoolStanding {
  const totalCents = nights.reduce(
    (sum, night) => sum + toCents(nightContributions(night, terms).total),
    0
  );
  const prizeCents = Math.max(0, totalCents - toCents(terms.trophyCost));
  const prizes = prizesByPlace(prizeCents, terms);
  const minNights = minimumNights(nights.length);

  const pointsOf = new Map(pointsTable?.map((row) => [row.playerId, row]));
  const compare = (a: PlayerTotal, b: PlayerTotal): number =>
    pointsTable
      ? comparePoints(pointsOf.get(a.playerId)!, pointsOf.get(b.playerId)!)
      : b.cents - a.cents;

  const players = playerTotals(nights).sort(
    (a, b) => compare(a, b) || a.playerName.localeCompare(b.playerName)
  );
  const qualified = players.filter((p) => p.nights >= minNights);
  const awards = awardPlaces(qualified, prizes, (a, b) => compare(a, b) === 0);

  const toRow = (p: PlayerTotal, place: number | null, prize: number): PoolRow => ({
    playerId: p.playerId,
    playerName: p.playerName,
    points: pointsOf.get(p.playerId)?.points ?? null,
    balance: fromCents(p.cents),
    nights: p.nights,
    nightsShort: Math.max(0, minNights - p.nights),
    place,
    prize: fromCents(prize),
  });

  return {
    scoring: pointsTable ? 'POINTS' : 'MONEY',
    total: fromCents(totalCents),
    prizeMoney: fromCents(prizeCents),
    unassigned: fromCents(prizes.slice(qualified.length).reduce((sum, cents) => sum + cents, 0)),
    nights: nights.length,
    minNights,
    ranked: qualified.map((p, i) => toRow(p, awards[i].place, awards[i].cents)),
    short: players.filter((p) => p.nights < minNights).map((p) => toRow(p, null, 0)),
    contributions: contributors(nights, terms),
  };
}
