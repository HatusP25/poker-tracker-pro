import { describe, it, expect } from 'vitest';
import {
  computePoolStanding,
  countBuyIns,
  minimumNights,
  nightContributions,
  PoolEntryRow,
  PoolNightRow,
  PoolTerms,
} from './prizePoolRules';

const terms = (over: Partial<PoolTerms> = {}): PoolTerms => ({
  contribution: 0.5,
  baseBuyIn: 5,
  trophyCost: 0,
  firstPct: 50,
  secondPct: 30,
  thirdPct: 20,
  ...over,
});

/** A player on a night: one $5 buy-in unless said otherwise, finishing `profit` up or down. */
const entry = (name: string, profit = 0, over: Partial<PoolEntryRow> = {}): PoolEntryRow => {
  const buyIn = over.buyIn ?? 5;
  return { playerId: name.toLowerCase(), playerName: name, isActive: true, buyIn, cashOut: buyIn + profit, ...over };
};

/** A deactivated player who only pads the pool to a round figure. */
const filler = (buyIns: number) => entry('Zed', 0, { isActive: false, buyIn: 5 * buyIns });

const night = (entries: PoolEntryRow[], rebuyEvents: PoolNightRow['rebuyEvents'] = []): PoolNightRow => ({
  sessionId: 's1',
  entries,
  rebuyEvents,
});

const summary = (rows: { playerName: string; place: number | null; prize: number }[]) =>
  rows.map((r) => [r.playerName, r.place, r.prize]);

describe('countBuyIns', () => {
  it.each([
    [5, [], 1], [10, [], 2], [15, [5], 3], [25, [20], 2], [17, [], 4],
    [3, [], 1],
    [5, [5], 2], // total edited down to its rebuys: still one opening buy-in
    [4, [5], 2],
  ])('countBuyIns(%d, %j) at base 5 is %d', (buyIn, observed, expected) =>
    expect(countBuyIns(buyIn, observed, 5)).toBe(expected));
});

describe('minimumNights', () => {
  it.each([[0, 1], [1, 1], [3, 1], [4, 2], [20, 7], [40, 14]])(
    'minimumNights(%d) is %d', (nights, expected) => expect(minimumNights(nights)).toBe(expected));
});

describe('nightContributions', () => {
  it('ignores derived rebuy rows', () => {
    const result = nightContributions(
      night([entry('Ana', 0, { buyIn: 10 })], [{ playerId: 'ana', amount: 5, derived: true }]),
      terms()
    );

    expect(result.players).toEqual([{ playerId: 'ana', playerName: 'Ana', buyIns: 2, amount: 1 }]);
    expect(result.total).toBe(1);
  });

  it('counts each live rebuy once, for the player who made it, in entry order', () => {
    const result = nightContributions(
      night(
        [entry('Luis', 0, { buyIn: 25 }), entry('Ana')],
        [{ playerId: 'luis', amount: 20, derived: false }]
      ),
      terms()
    );

    expect(result.players.map((p) => [p.playerName, p.buyIns, p.amount])).toEqual([
      ['Luis', 2, 1],
      ['Ana', 1, 0.5],
    ]);
    expect(result.total).toBe(1.5);
  });
});

describe('computePoolStanding', () => {
  const three = [entry('Ana', 30), entry('Luis', 20), entry('Marta', 10)];

  it("keeps a deactivated player's money but not their place", () => {
    const standing = computePoolStanding(
      [night([entry('Ana', -5), entry('Gone', 5, { isActive: false })])],
      terms()
    );

    expect(standing.total).toBe(1);
    expect([...standing.ranked, ...standing.short].map((r) => r.playerName)).toEqual(['Ana']);
  });

  it('pays 50/30/20', () => {
    const standing = computePoolStanding([night([...three, filler(4)])], terms({ contribution: 12.5 }));

    expect(standing.total).toBe(87.5);
    expect(standing.ranked.map((r) => r.prize)).toEqual([43.75, 26.25, 17.5]);
    expect(standing.ranked[0]).toEqual({
      playerId: 'ana', playerName: 'Ana', balance: 30, nights: 1, nightsShort: 0, place: 1, prize: 43.75,
    });
  });

  it('takes the trophy out first', () => {
    const standing = computePoolStanding(
      [night([...three, filler(17)])],
      terms({ contribution: 1, trophyCost: 10 })
    );

    expect(standing.total).toBe(20);
    expect(standing.prizeMoney).toBe(10);
    expect(standing.ranked.map((r) => r.prize)).toEqual([5, 3, 2]);
  });

  it('never pays below zero', () => {
    const standing = computePoolStanding(
      [night([...three, filler(2)])],
      terms({ contribution: 1, trophyCost: 10 })
    );

    expect(standing.total).toBe(5);
    expect(standing.prizeMoney).toBe(0);
    expect(standing.ranked.map((r) => r.prize)).toEqual([0, 0, 0]);
    expect(standing.unassigned).toBe(0);
  });

  it('gives leftover cents to first', () => {
    const standing = computePoolStanding([night(three)], terms({ contribution: 0.33 }));

    expect(standing.prizeMoney).toBe(0.99);
    expect(standing.ranked.map((r) => r.prize)).toEqual([0.51, 0.29, 0.19]);
  });

  it('shares a tie for first', () => {
    const standing = computePoolStanding(
      [night([entry('Luis', 20), entry('Ana', 20), entry('Marta', 10), filler(7)])],
      terms({ contribution: 1 })
    );

    expect(summary(standing.ranked)).toEqual([['Ana', 1, 4], ['Luis', 1, 4], ['Marta', 3, 2]]);
  });

  it('shares third among those tied for it', () => {
    const standing = computePoolStanding(
      [night([entry('Ana', 30), entry('Luis', 20), entry('Marta', 10), entry('Pedro', 10), filler(6)])],
      terms({ contribution: 1 })
    );

    expect(summary(standing.ranked)).toEqual([
      ['Ana', 1, 5], ['Luis', 2, 3], ['Marta', 3, 1], ['Pedro', 3, 1],
    ]);
  });

  it('hands the spare cents of a tie out in name order', () => {
    // 100 cents, all three tied: 34 / 33 / 33.
    const standing = computePoolStanding(
      [night([entry('Marta'), entry('Luis'), entry('Ana'), filler(1)])],
      terms({ contribution: 0.25 })
    );

    expect(summary(standing.ranked)).toEqual([['Ana', 1, 0.34], ['Luis', 1, 0.33], ['Marta', 1, 0.33]]);
  });

  it('ties balances that differ only by float noise', () => {
    // Ana wins 0.10 then 0.20; Luis wins 0.30 once.
    const standing = computePoolStanding(
      [night([entry('Ana', 0.1), entry('Luis', 0.3)]), night([entry('Ana', 0.2), entry('Luis', 0)])],
      terms()
    );

    expect(standing.ranked.map((r) => [r.playerName, r.place, r.balance])).toEqual([
      ['Ana', 1, 0.3],
      ['Luis', 1, 0.3],
    ]);
  });

  it('leaves prizes unassigned', () => {
    const standing = computePoolStanding(
      [night([entry('Ana', 5), entry('Luis', -5), filler(8)])],
      terms({ contribution: 1 })
    );

    expect(standing.ranked.map((r) => r.prize)).toEqual([5, 3]);
    expect(standing.unassigned).toBe(2);
  });

  it('lets a negative balance place', () => {
    const standing = computePoolStanding(
      [night([entry('Ana', 3), entry('Luis', 1), entry('Marta', -4)])],
      terms()
    );

    expect(standing.ranked[2]).toMatchObject({ playerName: 'Marta', balance: -4, place: 3, prize: 0.3 });
  });

  it('says how short a player is', () => {
    const nights = Array.from({ length: 20 }, (_, i) =>
      night(i < 5 ? [entry('Ana'), entry('Pedro', 2)] : [entry('Ana')])
    );

    const standing = computePoolStanding(nights, terms());

    expect(standing.nights).toBe(20);
    expect(standing.minNights).toBe(7);
    expect(standing.ranked.map((r) => r.playerName)).toEqual(['Ana']);
    expect(standing.short).toEqual([
      { playerId: 'pedro', playerName: 'Pedro', balance: 10, nights: 5, nightsShort: 2, place: null, prize: 0 },
    ]);
  });

  it('handles a pool with no nights', () => {
    expect(computePoolStanding([], terms())).toEqual({
      total: 0, prizeMoney: 0, unassigned: 0, nights: 0, minNights: 1, ranked: [], short: [],
    });
  });
});
