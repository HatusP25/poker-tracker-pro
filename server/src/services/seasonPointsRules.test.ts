import { describe, it, expect } from 'vitest';
import {
  comparePoints,
  computeSeasonPoints,
  HUNT_STARTS_AFTER,
  PointsNightRow,
  PointsRow,
} from './seasonPointsRules';

/** A night on day `day`, from each player's profit on a $20 buy-in. */
const night = (
  day: number,
  results: Record<string, number>,
  over: Partial<PointsNightRow> = {}
): PointsNightRow => ({
  sessionId: `n${String(day).padStart(2, '0')}`,
  date: new Date(Date.UTC(2027, 0, day)),
  createdAt: new Date(Date.UTC(2027, 0, day, 23)),
  entries: Object.entries(results).map(([name, profit]) => ({
    playerId: name.toLowerCase(),
    playerName: name,
    buyIn: 20,
    cashOut: 20 + profit,
  })),
  ...over,
});

const NAMES = ['Ana', 'Bo', 'Cleo', 'Dee', 'Eli', 'Fay', 'Gus', 'Hal', 'Ivy'];

/** Nights from day 1, one for each set of results. */
const season = (...results: Record<string, number>[]) => results.map((r, i) => night(i + 1, r));

/** `count` nights on which Ana beats Bo, so Ana leads with 2 points a night to Bo's 1. */
const anaLeads = (count = HUNT_STARTS_AFTER) =>
  season(...Array.from({ length: count }, () => ({ Ana: 10, Bo: -10 })));

const placePoints = (results: Record<string, number>) =>
  Object.fromEntries(
    computeSeasonPoints([night(1, results)]).nights[0].players.map((p) => [p.playerId, p.placePoints])
  );

/** What happened on the last night of a season. */
const lastNight = (nights: PointsNightRow[]) => {
  const result = computeSeasonPoints(nights);
  const last = result.nights[result.nights.length - 1];
  return {
    huntedId: last.huntedId,
    hunt: Object.fromEntries(last.players.map((p) => [p.playerId, p.huntPoints])),
    points: Object.fromEntries(last.players.map((p) => [p.playerId, p.points])),
  };
};

describe('places', () => {
  it.each([2, 3, 4, 5, 6, 7, 8, 9])('gives first of %i that many points and last 1', (size) => {
    const results = Object.fromEntries(NAMES.slice(0, size).map((name, i) => [name, 100 - i]));

    expect(Object.values(placePoints(results))).toEqual(
      Array.from({ length: size }, (_, i) => size - i)
    );
  });

  it('gives a table of five 5, 4, 3, 2, 1 however it is entered', () => {
    expect(placePoints({ Ana: -5, Bo: 20, Cleo: -15, Dee: 0, Eli: 7 })).toEqual({
      bo: 5,
      eli: 4,
      dee: 3,
      ana: 2,
      cleo: 1,
    });
  });

  it('shares first of five between two at 4.5 each', () => {
    expect(placePoints({ Ana: 10, Bo: 10, Cleo: 0, Dee: -5, Eli: -15 })).toEqual({
      ana: 4.5,
      bo: 4.5,
      cleo: 3,
      dee: 2,
      eli: 1,
    });
  });

  it('shares last of five between two at 1.5 each', () => {
    expect(placePoints({ Ana: 20, Bo: 10, Cleo: 0, Dee: -15, Eli: -15 })).toEqual({
      ana: 5,
      bo: 4,
      cleo: 3,
      dee: 1.5,
      eli: 1.5,
    });
  });

  it('gives three level in the middle of five 3 each', () => {
    expect(placePoints({ Ana: 20, Bo: 0, Cleo: 0, Dee: 0, Eli: -20 })).toEqual({
      ana: 5,
      bo: 3,
      cleo: 3,
      dee: 3,
      eli: 1,
    });
  });

  it('gives everyone level the average', () => {
    expect(placePoints({ Ana: 0, Bo: 0, Cleo: 0, Dee: 0 })).toEqual({
      ana: 2.5,
      bo: 2.5,
      cleo: 2.5,
      dee: 2.5,
    });
  });

  it('ties results that are only a floating-point error apart', () => {
    const entries = [
      { playerId: 'ana', playerName: 'Ana', buyIn: 0, cashOut: 0.1 + 0.2 },
      { playerId: 'bo', playerName: 'Bo', buyIn: 0, cashOut: 0.3 },
    ];
    const [{ players }] = computeSeasonPoints([night(1, {}, { entries })]).nights;

    expect(players.map((p) => p.placePoints)).toEqual([1.5, 1.5]);
  });
});

describe('leader hunt', () => {
  it('starts on the 11th night', () => {
    // Bo beats the leader on the 10th night and again on the 11th.
    const upset = { Ana: -10, Bo: 10 };
    const nights = season(...Array.from({ length: 9 }, () => ({ Ana: 10, Bo: -10 })), upset, upset);
    const [tenth, eleventh] = computeSeasonPoints(nights).nights.slice(9);

    expect(HUNT_STARTS_AFTER).toBe(10);
    expect(computeSeasonPoints(nights).nights.slice(0, 10).map((n) => n.huntedId)).toEqual(
      Array(10).fill(null)
    );
    expect(tenth.players.map((p) => p.huntPoints)).toEqual([0, 0]);
    expect(eleventh.huntedId).toBe('ana');
    expect(eleventh.players).toEqual([
      { playerId: 'bo', placePoints: 2, huntPoints: 1, points: 3 },
      { playerId: 'ana', placePoints: 1, huntPoints: 0, points: 1 },
    ]);
  });

  it('gives a point above the leader, none level with them and none to the leader', () => {
    const last = lastNight([...anaLeads(), night(11, { Ana: 0, Bo: 10, Cleo: 0, Dee: -10 })]);

    expect(last.huntedId).toBe('ana');
    expect(last.hunt).toEqual({ ana: 0, bo: 1, cleo: 0, dee: 0 });
    expect(last.points).toEqual({ ana: 2.5, bo: 5, cleo: 2.5, dee: 1 });
  });

  it('hunts nobody when the leader is absent', () => {
    const last = lastNight([...anaLeads(), night(11, { Bo: 10, Cleo: -10 })]);

    expect(last.huntedId).toBeNull();
    expect(last.hunt).toEqual({ bo: 0, cleo: 0 });
  });

  it('gives nothing when the leader finishes first', () => {
    const last = lastNight([...anaLeads(), night(11, { Ana: 30, Bo: 0, Cleo: -30 })]);

    expect(last.huntedId).toBe('ana');
    expect(last.hunt).toEqual({ ana: 0, bo: 0, cleo: 0 });
  });

  it('gives all four others a point when the leader finishes last of five', () => {
    const last = lastNight([
      ...anaLeads(),
      night(11, { Ana: -40, Bo: 20, Cleo: 15, Dee: 5, Eli: 0 }),
    ]);

    expect(last.hunt).toEqual({ ana: 0, bo: 1, cleo: 1, dee: 1, eli: 1 });
    expect(last.points).toEqual({ ana: 1, bo: 6, cleo: 5, dee: 4, eli: 3 });
  });

  it('takes the leader from before the night', () => {
    // Ana wins six of the first ten: 16 points to Bo's 14.
    const before = season(
      ...Array.from({ length: 10 }, (_, i) => (i < 6 ? { Ana: 10, Bo: -10 } : { Ana: -10, Bo: 10 }))
    );
    const overtake = night(11, { Bo: 20, Cleo: 10, Dee: 0, Eli: -10, Ana: -20 });

    const eleventh = computeSeasonPoints([...before, overtake]);
    expect(eleventh.nights[10].huntedId).toBe('ana');
    expect(eleventh.nights[10].order.slice(0, 2)).toEqual(['bo', 'ana']);
    expect(eleventh.huntedId).toBe('bo');

    const last = lastNight([...before, overtake, night(12, { Ana: 10, Bo: -10 })]);
    expect(last.huntedId).toBe('bo');
    expect(last.hunt).toEqual({ ana: 1, bo: 0 });
  });

  it('names the next night’s target only once ten nights are counted', () => {
    expect(computeSeasonPoints(anaLeads(9)).huntedId).toBeNull();
    expect(computeSeasonPoints(anaLeads(10)).huntedId).toBe('ana');
  });

  it('hunts the one ahead on money when level on points and nights won', () => {
    const nights = season(
      ...Array.from({ length: 10 }, (_, i) => (i % 2 ? { Ana: 10, Bo: -10 } : { Ana: -20, Bo: 20 }))
    );
    const { table, huntedId } = computeSeasonPoints(nights);

    expect(table.map((r) => [r.playerId, r.points, r.nightsWon])).toEqual([
      ['bo', 15, 5],
      ['ana', 15, 5],
    ]);
    expect(huntedId).toBe('bo');
    expect(lastNight([...nights, night(11, { Ana: 10, Bo: -10 })]).hunt).toEqual({ ana: 1, bo: 0 });
  });

  it('hunts the one with more nights won when level on points, whatever the money', () => {
    const nights = season(
      ...Array.from({ length: 10 }, (_, i): Record<string, number> =>
        i % 2 ? { Bo: 10, Ana: 5, Cleo: -15 } : { Dee: 15, Ana: 5, Bo: -20 }
      )
    );
    const { table, huntedId } = computeSeasonPoints(nights);

    expect(table.slice(0, 2).map((r) => [r.playerId, r.points, r.nightsWon, r.balance])).toEqual([
      ['bo', 20, 5, -50],
      ['ana', 20, 0, 50],
    ]);
    expect(huntedId).toBe('bo');
  });

  it('hunts nobody while first place is level on every tiebreak', () => {
    const level = season(
      ...Array.from({ length: 10 }, (_, i) => (i % 2 ? { Ana: 10, Bo: -10 } : { Ana: -10, Bo: 10 }))
    );

    expect(computeSeasonPoints(level).huntedId).toBeNull();

    const last = lastNight([...level, night(11, { Ana: -10, Bo: 10 })]);
    expect(last.huntedId).toBeNull();
    expect(last.hunt).toEqual({ ana: 0, bo: 0 });
  });
});

describe('table', () => {
  const row = (over: Partial<PointsRow>): PointsRow => ({
    playerId: 'ana',
    playerName: 'Ana',
    points: 10,
    huntPoints: 0,
    nightsWon: 2,
    balance: 50,
    nights: 4,
    ...over,
  });

  it('separates by points, then nights won, then money', () => {
    expect(comparePoints(row({ points: 11, nightsWon: 0, balance: 0 }), row({}))).toBeLessThan(0);
    expect(comparePoints(row({ nightsWon: 3, balance: 0 }), row({}))).toBeLessThan(0);
    expect(comparePoints(row({ balance: 51 }), row({}))).toBeLessThan(0);
    expect(comparePoints(row({}), row({ balance: 51 }))).toBeGreaterThan(0);
    expect(comparePoints(row({}), row({ playerName: 'Bo', huntPoints: 3, nights: 9 }))).toBe(0);
  });

  it('adds up points, hunt points, nights won, money and nights', () => {
    const { table } = computeSeasonPoints([
      ...anaLeads(),
      night(11, { Ana: -0.1, Bo: 0.1 }),
    ]);

    expect(table).toEqual([
      { playerId: 'ana', playerName: 'Ana', points: 21, huntPoints: 0, nightsWon: 10, balance: 99.9, nights: 11 },
      { playerId: 'bo', playerName: 'Bo', points: 13, huntPoints: 1, nightsWon: 1, balance: -99.9, nights: 11 },
    ]);
  });

  it('counts a shared first as a night won for each, and lists level players by name', () => {
    const { table } = computeSeasonPoints([night(1, { Cleo: 5, Bo: 5, Ana: -10 })]);

    expect(table.map((r) => [r.playerName, r.points, r.nightsWon])).toEqual([
      ['Bo', 2.5, 1],
      ['Cleo', 2.5, 1],
      ['Ana', 1, 0],
    ]);
  });

  it('keeps players who missed a night in that night’s order', () => {
    const { nights } = computeSeasonPoints(season({ Ana: 10, Bo: -10 }, { Cleo: 5, Dee: -5 }));

    expect(nights[1].order).toEqual(['ana', 'cleo', 'dee', 'bo']);
  });
});

describe('order of nights', () => {
  const date = new Date(Date.UTC(2027, 0, 5));
  const at = (hour: number) => new Date(Date.UTC(2027, 0, 5, hour));

  it('counts two nights on one date as they were created, without reordering the input', () => {
    const late = night(5, { Ana: 10, Bo: -10 }, { sessionId: 'a', date, createdAt: at(22) });
    const early = night(5, { Ana: -10, Bo: 10 }, { sessionId: 'b', date, createdAt: at(18) });
    const input = [late, early];

    const { nights } = computeSeasonPoints(input);

    expect(nights.map((n) => n.sessionId)).toEqual(['b', 'a']);
    expect(input).toEqual([late, early]);
  });

  it('goes by date first, and by id when all else is equal', () => {
    const { nights } = computeSeasonPoints([
      night(6, { Ana: 0 }, { sessionId: 'a' }),
      night(5, { Ana: 0 }, { sessionId: 'c', date, createdAt: at(20) }),
      night(5, { Ana: 0 }, { sessionId: 'b', date, createdAt: at(20) }),
    ]);

    expect(nights.map((n) => n.sessionId)).toEqual(['b', 'c', 'a']);
  });

  it('hunts the leader of the first night of a date on the second', () => {
    const before = anaLeads(9);
    const first = night(20, { Ana: -10, Bo: 10 }, { sessionId: 'x', createdAt: at(18) });
    const second = night(20, { Ana: -10, Bo: 10 }, { sessionId: 'y', createdAt: at(22) });

    const { nights } = computeSeasonPoints([second, first, ...before]);

    expect(nights[9].huntedId).toBeNull();
    expect(nights[10]).toMatchObject({ sessionId: 'y', huntedId: 'ana' });
  });
});

it('gives an empty season empty lists and nobody to hunt', () => {
  expect(computeSeasonPoints([])).toEqual({ nights: [], table: [], huntedId: null });
});
