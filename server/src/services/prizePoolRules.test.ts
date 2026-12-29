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
import { computeSeasonPoints } from './seasonPointsRules';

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

const night = (entries: PoolEntryRow[]): PoolNightRow => ({ sessionId: 's1', entries });

const summary = (rows: { playerName: string; place: number | null; prize: number }[]) =>
  rows.map((r) => [r.playerName, r.place, r.prize]);

describe('countBuyIns', () => {
  it.each([
    [5, 10, 1], [10, 10, 1], [15, 10, 2], [20, 10, 2], [20.01, 10, 3], [3, 10, 1], [0, 10, 1],
    [17, 5, 4],
  ])('countBuyIns(%d, %d) is %d', (buyIn, base, expected) =>
    expect(countBuyIns(buyIn, base)).toBe(expected));
});

describe('minimumNights', () => {
  it.each([[0, 1], [1, 1], [3, 1], [4, 2], [20, 7], [40, 14]])(
    'minimumNights(%d) is %d', (nights, expected) => expect(minimumNights(nights)).toBe(expected));
});

describe('nightContributions', () => {
  it('owes the same for $20 typed in as for four $5 buy-ins rebought live, in entry order', () => {
    const entries = [entry('Luis', 0, { buyIn: 20 }), entry('Ana')];
    // What a live night saves beside the totals; the pool must not read it.
    const liveRows = {
      rebuyEvents: [5, 5, 5].map((amount) => ({ playerId: 'luis', amount, derived: false })),
    };

    const typed = nightContributions(night(entries), terms({ baseBuyIn: 10 }));
    const live = nightContributions({ ...night(entries), ...liveRows }, terms({ baseBuyIn: 10 }));

    expect(live).toEqual(typed);
    expect(typed).toEqual({
      total: 1.5,
      players: [
        { playerId: 'luis', playerName: 'Luis', buyIns: 2, amount: 1 },
        { playerId: 'ana', playerName: 'Ana', buyIns: 1, amount: 0.5 },
      ],
    });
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

  it('adds up what each player put in over the year, whoever has left included', () => {
    const { total, contributions } = computePoolStanding(
      [
        night([entry('Bo'), entry('Ana'), entry('Gone', 0, { buyIn: 20, isActive: false })]),
        night([entry('Ana', 0, { buyIn: 12.5 })]),
      ],
      terms()
    );

    // Ana and Gone paid for four each; the name breaks the tie.
    expect(contributions).toEqual([
      { playerId: 'ana', playerName: 'Ana', amount: 2, boughtIn: 17.5 },
      { playerId: 'gone', playerName: 'Gone', amount: 2, boughtIn: 20 },
      { playerId: 'bo', playerName: 'Bo', amount: 0.5, boughtIn: 5 },
    ]);
    expect(contributions.reduce((sum, c) => sum + c.amount, 0)).toBe(total);
  });

  it('pays 50/30/20', () => {
    const standing = computePoolStanding([night([...three, filler(4)])], terms({ contribution: 12.5 }));

    expect(standing.total).toBe(87.5);
    expect(standing.ranked.map((r) => r.prize)).toEqual([43.75, 26.25, 17.5]);
    expect(standing.ranked[0]).toEqual({
      playerId: 'ana', playerName: 'Ana', points: null, balance: 30, nights: 1, nightsShort: 0, place: 1, prize: 43.75,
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
      { playerId: 'pedro', playerName: 'Pedro', points: null, balance: 10, nights: 5, nightsShort: 2, place: null, prize: 0 },
    ]);
  });

  it('handles a pool with no nights', () => {
    expect(computePoolStanding([], terms())).toEqual({
      scoring: 'MONEY', total: 0, prizeMoney: 0, unassigned: 0, nights: 0, minNights: 1, ranked: [], short: [],
      contributions: [],
    });
  });
});

describe('a pool in a points season', () => {
  const table = (nights: PoolNightRow[]) =>
    computeSeasonPoints(
      nights.map(({ entries }, i) => ({
        sessionId: `s${i}`,
        date: new Date(Date.UTC(2027, 0, i + 1)),
        createdAt: new Date(Date.UTC(2027, 0, i + 1)),
        entries,
      }))
    ).table;

  // Bo makes the most money on one huge night; Ana finishes above Bo on the other two.
  const small = [entry('Ana', 5), entry('Bo', 0), entry('Cleo', -5)];
  const nights = [
    night(small),
    night(small),
    night([entry('Ana', -40), entry('Bo', 100), entry('Cleo', -60)]),
  ];

  it('ranks by points, with the money beside them', () => {
    const standing = computePoolStanding(nights, terms({ contribution: 1 }), table(nights));

    expect(standing.scoring).toBe('POINTS');
    expect(standing.ranked.map((r) => [r.playerName, r.points, r.balance, r.place, r.prize])).toEqual([
      ['Ana', 8, -30, 1, 4.5],
      ['Bo', 7, 100, 2, 2.7],
      ['Cleo', 3, -70, 3, 1.8],
    ]);
  });

  it('ranks the same nights by money in a money season', () => {
    const standing = computePoolStanding(nights, terms({ contribution: 1 }));

    expect(standing.scoring).toBe('MONEY');
    expect(standing.ranked.map((r) => [r.playerName, r.points, r.place, r.prize])).toEqual([
      ['Bo', null, 1, 4.5],
      ['Ana', null, 2, 2.7],
      ['Cleo', null, 3, 1.8],
    ]);
  });

  it('shares a prize only between players level on every tiebreak', () => {
    // Ana and Bo are level on points and nights won; money splits them.
    const split = [
      night([entry('Ana', 5), entry('Bo', -5)]),
      night([entry('Ana', -10), entry('Bo', 10)]),
    ];
    const level = [
      night([entry('Ana', 5), entry('Bo', -5)]),
      night([entry('Ana', -5), entry('Bo', 5)]),
    ];
    const places = (n: PoolNightRow[]) =>
      summary(computePoolStanding(n, terms({ contribution: 2.5 }), table(n)).ranked);

    expect(places(split)).toEqual([['Bo', 1, 5], ['Ana', 2, 3]]);
    expect(places(level)).toEqual([['Ana', 1, 4], ['Bo', 1, 4]]);
  });

  it('hides a deactivated player without moving anyone’s points, and keeps the minimum of nights', () => {
    const withGone = [
      ...Array.from({ length: 3 }, () =>
        night([entry('Gone', 10, { isActive: false }), entry('Ana', 0), entry('Bo', -10)])
      ),
      night([entry('Dee', 50), entry('Ana', 0), entry('Bo', -50)]),
    ];
    const standing = computePoolStanding(withGone, terms(), table(withGone));

    expect(standing.ranked.map((r) => [r.playerName, r.points, r.place])).toEqual([
      ['Ana', 8, 1],
      ['Bo', 4, 2],
    ]);
    expect(standing.short.map((r) => [r.playerName, r.points, r.nightsShort])).toEqual([['Dee', 3, 1]]);
  });
});
