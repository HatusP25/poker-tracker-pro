import { deriveRebuyAmounts } from '../utils/rebuys';

/**
 * Pure rules for the annual prize pool: every buy-in adds a fixed contribution,
 * paid on top of it, and the year's top three share what has collected.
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
  rebuyEvents: { playerId: string; amount: number; derived: boolean }[];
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

export interface PoolRow {
  playerId: string;
  playerName: string;
  balance: number;
  nights: number;
  nightsShort: number;
  place: number | null;
  prize: number;
}

export interface PoolStanding {
  total: number;
  prizeMoney: number;
  unassigned: number;
  nights: number;
  minNights: number;
  ranked: PoolRow[];
  short: PoolRow[];
}

const toCents = (amount: number): number => Math.round(amount * 100);
const fromCents = (cents: number): number => cents / 100;

/**
 * How many buy-ins a player paid for on one night. Each rebuy observed live
 * counts once, whatever its size; what is left of the total is the opening
 * buy-in, counted in standard buy-ins and never as less than one.
 */
export function countBuyIns(buyIn: number, observedRebuys: number[], baseBuyIn: number): number {
  const opening = buyIn - observedRebuys.reduce((sum, amount) => sum + amount, 0);
  return observedRebuys.length + 1 + deriveRebuyAmounts(opening, baseBuyIn).length;
}

/** What each player owes the pool for one night. Derived rebuy rows only restate the total. */
export function nightContributions(night: PoolNightRow, terms: PoolTerms): NightContributions {
  const contributionCents = toCents(terms.contribution);
  let totalCents = 0;

  const players = night.entries.map(({ playerId, playerName, buyIn }) => {
    const observed = night.rebuyEvents
      .filter((r) => r.playerId === playerId && !r.derived)
      .map((r) => r.amount);
    const buyIns = countBuyIns(buyIn, observed, terms.baseBuyIn);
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

/** Active players' net balance (in cents) and nights played, best first, then by name. */
function playerTotals(nights: PoolNightRow[]) {
  const totals = new Map<
    string,
    { playerId: string; playerName: string; cents: number; nights: number }
  >();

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

  return [...totals.values()].sort(
    (a, b) => b.cents - a.cents || a.playerName.localeCompare(b.playerName)
  );
}

/** First, second and third prize in cents. First takes whatever rounding leaves over. */
function prizesByPlace(prizeCents: number, terms: PoolTerms): number[] {
  const second = Math.floor((prizeCents * terms.secondPct) / 100);
  const third = Math.floor((prizeCents * terms.thirdPct) / 100);
  return [prizeCents - second - third, second, third];
}

/**
 * Each ranked player's place and prize. Players level on balance take consecutive
 * places and split those places' prizes; spare cents go one each in name order.
 */
function awardPlaces(balances: number[], prizes: number[]) {
  const awards: { place: number; cents: number }[] = [];

  for (let start = 0; start < balances.length; ) {
    let end = start + 1;
    while (end < balances.length && balances[end] === balances[start]) end++;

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

/** The pool as it stands: what has collected, and who would win it today. */
export function computePoolStanding(nights: PoolNightRow[], terms: PoolTerms): PoolStanding {
  const totalCents = nights.reduce(
    (sum, night) => sum + toCents(nightContributions(night, terms).total),
    0
  );
  const prizeCents = Math.max(0, totalCents - toCents(terms.trophyCost));
  const prizes = prizesByPlace(prizeCents, terms);
  const minNights = minimumNights(nights.length);

  const players = playerTotals(nights);
  const qualified = players.filter((p) => p.nights >= minNights);
  const awards = awardPlaces(qualified.map((p) => p.cents), prizes);

  const toRow = (
    p: (typeof players)[number],
    place: number | null,
    prize: number
  ): PoolRow => ({
    playerId: p.playerId,
    playerName: p.playerName,
    balance: fromCents(p.cents),
    nights: p.nights,
    nightsShort: Math.max(0, minNights - p.nights),
    place,
    prize: fromCents(prize),
  });

  return {
    total: fromCents(totalCents),
    prizeMoney: fromCents(prizeCents),
    unassigned: fromCents(prizes.slice(qualified.length).reduce((sum, cents) => sum + cents, 0)),
    nights: nights.length,
    minNights,
    ranked: qualified.map((p, i) => toRow(p, awards[i].place, awards[i].cents)),
    short: players.filter((p) => p.nights < minNights).map((p) => toRow(p, null, 0)),
  };
}
