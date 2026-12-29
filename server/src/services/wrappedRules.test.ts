import { describe, it, expect } from 'vitest';
import { computeWrapped, assignPersonas, type WrappedSessionRow } from './wrappedRules';
import { filterRowsToActive } from './activeRoster';
import { computeSeasonPoints } from './seasonPointsRules';
import type { BeltLineage } from '../types/banter';

const NAMES: Record<string, string> = { a: 'Ana', b: 'Bruno', c: 'Caro', d: 'Dani' };

/** A night from `{ playerId: profit }`, everyone in for `buyIn`. */
let seq = 0;
const night = (
  date: string,
  profits: Record<string, number>,
  opts: { rebuys?: Record<string, number>; buyIn?: number; nightPot?: number; nightPlayerCount?: number } = {}
): WrappedSessionRow => {
  const buyIn = opts.buyIn ?? 20;
  return {
    id: `s${++seq}`,
    date: `${date}T00:00:00.000Z`,
    createdAt: new Date(1_700_000_000_000 + seq * 1000).toISOString(),
    entries: Object.entries(profits).map(([playerId, p]) => ({
      playerId,
      playerName: NAMES[playerId],
      buyIn,
      cashOut: buyIn + p,
      rebuyCount: opts.rebuys?.[playerId] ?? 0,
    })),
    ...(opts.nightPot !== undefined && { nightPot: opts.nightPot }),
    ...(opts.nightPlayerCount !== undefined && { nightPlayerCount: opts.nightPlayerCount }),
  };
};

const NO_BELT: BeltLineage = { current: null, history: [], totalTitleChanges: 0 };
const period = { kind: 'year' as const, id: '2026', label: '2026' };
const run = (sessions: WrappedSessionRow[], belt: BeltLineage = NO_BELT) =>
  computeWrapped({ sessions, belt, period, nicknames: new Map(), take: 0 });

describe('computeWrapped', () => {
  it('is empty, not broken, when nothing was played', () => {
    const w = run([]);
    expect(w.totals).toEqual({ nights: 0, pot: 0, rebuys: 0, seats: 0, players: 0, take: 0 });
    expect(w.months).toEqual([]);
    expect(w.players).toEqual([]);
    expect(w.championId).toBeNull();
    expect(w.race).toEqual({ dates: [], series: [], leaders: [], leadChanges: 0 });
  });

  it('totals the nights, the pot, the seats and the rebuys', () => {
    const w = run([
      night('2026-01-01', { a: 10, b: -10 }, { rebuys: { b: 2 } }),
      night('2026-01-08', { a: 5, b: -10, c: 5 }, { rebuys: { a: 1 } }),
    ]);
    expect(w.totals).toEqual({ nights: 2, pot: 100, rebuys: 3, seats: 5, players: 3, take: 0 });
    expect(w.rebuyKing).toEqual({ playerId: 'b', value: 2 });
  });

  it('reads the pot and seats of a narrowed night from the night itself (D-010)', () => {
    const w = run([night('2026-01-01', { a: 10, b: -10 }, { nightPot: 300, nightPlayerCount: 6 })]);
    expect(w.totals.pot).toBe(300);
    expect(w.totals.seats).toBe(6);
    expect(w.biggestPot).toMatchObject({ value: 300, players: 6 });
  });

  it('counts an emptied night without inventing players', () => {
    const w = run([
      night('2026-01-01', { a: 10, b: -10 }),
      night('2026-01-08', {}, { nightPot: 90, nightPlayerCount: 3 }),
    ]);
    expect(w.totals).toMatchObject({ nights: 2, pot: 130, players: 2 });
    expect(w.race.leaders).toEqual(['a', 'a']);
  });

  it('keeps quiet months in the run so the calendar has no holes', () => {
    const w = run([night('2025-11-30', { a: 1, b: -1 }), night('2026-02-01', { a: 1, b: -1 })]);
    expect(w.months).toEqual([
      { month: '2025-11', nights: 1 },
      { month: '2025-12', nights: 0 },
      { month: '2026-01', nights: 0 },
      { month: '2026-02', nights: 1 },
    ]);
  });

  it('ranks players by profit and crowns the top one', () => {
    const w = run([night('2026-01-01', { a: -5, b: 20, c: -15 })]);
    expect(w.players.map((p) => [p.playerId, p.rank, p.profit])).toEqual([
      ['b', 1, 20],
      ['a', 2, -5],
      ['c', 3, -15],
    ]);
    expect(w.championId).toBe('b');
  });

  it('lets a tie be a tie, and skips the places it used up', () => {
    const w = run([night('2026-01-01', { a: 20, b: 5, c: 5, d: -30 })]);
    expect(w.players.map((p) => [p.playerId, p.rank])).toEqual([['a', 1], ['b', 2], ['c', 2], ['d', 4]]);
    expect(w.championIds).toEqual(['a']);
    expect(run([night('2026-01-01', { a: 10, b: 10, c: -20 })]).championIds).toEqual(['a', 'b']);
    expect(run([]).championIds).toEqual([]);
  });

  it('says what it cost to have that night, and who else had one just as bad', () => {
    const w = run([
      night('2026-01-01', { a: 30, b: -30 }, { buyIn: 40, rebuys: { b: 3 } }),
      night('2026-01-08', { a: -30, c: 30 }),
    ]);
    expect(w.worstNight).toMatchObject({ playerId: 'b', value: -30, buyIn: 40, rebuys: 3 });
    expect(w.worstTies.map((t) => t.playerId)).toEqual(['a']);
  });

  it('carries the crew’s combined take, whatever it adds up to', () => {
    const rows = [night('2026-01-01', { a: 10, b: -10 })];
    expect(computeWrapped({ sessions: rows, belt: NO_BELT, period, nicknames: new Map(), take: -5 }).totals.take).toBe(-5);
  });

  it('runs the race in date order and counts changes at the top', () => {
    const w = run([
      night('2026-01-15', { a: -30, b: 30 }),
      night('2026-01-01', { a: 10, b: -10 }),
      night('2026-01-22', { a: 60, b: -60 }),
    ]);
    expect(w.race.dates.map((d) => d.slice(0, 10))).toEqual(['2026-01-01', '2026-01-15', '2026-01-22']);
    expect(w.race.series.find((s) => s.playerId === 'a')?.totals).toEqual([10, -20, 40]);
    expect(w.race.leaders).toEqual(['a', 'b', 'a']);
    expect(w.race.leadChanges).toBe(2);
  });

  it('lets a tied leader keep the lead', () => {
    const w = run([night('2026-01-01', { b: 10, c: -10 }), night('2026-01-08', { a: 10, c: -10 })]);
    expect(w.race.leaders).toEqual(['b', 'b']);
    expect(w.race.leadChanges).toBe(0);
  });

  it('finds the best and worst nights, and only real ones', () => {
    const w = run([night('2026-01-01', { a: 10, b: -10 }), night('2026-01-08', { a: -45, b: 45 })]);
    expect(w.bestNight).toMatchObject({ playerId: 'b', value: 45 });
    expect(w.worstNight).toMatchObject({ playerId: 'a', value: -45 });
    const flat = run([night('2026-01-01', { a: 0, b: 0 })]);
    expect(flat.bestNight).toBeNull();
    expect(flat.worstNight).toBeNull();
  });

  it('needs three in a row to call it a streak, and an even night breaks it', () => {
    const w = run([
      night('2026-01-01', { a: 5, b: -5 }),
      night('2026-01-02', { a: 5, b: -5 }),
      night('2026-01-03', { a: 5, b: 0, c: -5 }),
      night('2026-01-04', { a: -5, b: 5 }),
    ]);
    expect(w.hotStreak).toEqual({ playerId: 'a', count: 3 });
    expect(w.coldStreak).toBeNull();
  });

  it('picks the closest well-fought pair as the rivalry', () => {
    const nights = [1, 2, 3, 4].map((i) =>
      // a and b trade nights; both always beat c.
      night(`2026-01-0${i}`, i % 2 ? { a: 10, b: 5, c: -15 } : { a: 5, b: 10, c: -15 })
    );
    const { rivalry } = run(nights);
    expect(new Set([rivalry?.aId, rivalry?.bId])).toEqual(new Set(['a', 'b']));
    expect(rivalry).toMatchObject({ aAhead: 2, bAhead: 2, shared: 4 });
  });

  it('gives each player a nemesis and a favourite from three shared nights up', () => {
    const w = run([1, 2, 3].map((i) => night(`2026-01-0${i}`, { a: 20, b: -20 })));
    const a = w.players.find((p) => p.playerId === 'a')!;
    const b = w.players.find((p) => p.playerId === 'b')!;
    expect(a.favourite).toEqual({ opponentId: 'b', ahead: 3, behind: 0, shared: 3 });
    expect(a.nemesis).toBeNull();
    expect(b.nemesis).toEqual({ opponentId: 'a', ahead: 0, behind: 3, shared: 3 });
    expect(run([night('2026-01-01', { a: 20, b: -20 })]).players[0].favourite).toBeNull();
  });

  it('lines each player up night by night, with a gap where they were absent', () => {
    const w = run([night('2026-01-01', { a: 10, b: -10 }), night('2026-01-02', { b: 4, c: -4 })]);
    expect(w.players.find((p) => p.playerId === 'a')!.results).toEqual([10, null]);
    expect(w.players.find((p) => p.playerId === 'b')!.results).toEqual([-10, 4]);
  });

  it('counts only the title changes inside the period', () => {
    const reign = (playerId: string, toDate: string | null) => ({
      playerId, playerName: NAMES[playerId], fromDate: '2025-01-01T00:00:00.000Z',
      toDate, nightsHeld: 4, defenses: 2, takenFromPlayerName: null,
    });
    const w = run([night('2026-01-01', { a: 10, b: -10 }), night('2026-02-01', { a: 10, b: -10 })], {
      current: reign('a', null),
      history: [reign('b', '2025-06-01T00:00:00.000Z'), reign('b', '2026-01-01T00:00:00.000Z')],
      totalTitleChanges: 2,
    });
    expect(w.belt).toEqual({ holderId: 'a', nightsHeld: 4, defenses: 2, titleChanges: 1 });
  });
});

describe('assignPersonas', () => {
  const player = (id: string, over: Partial<Parameters<typeof assignPersonas>[0][number]>) => ({
    playerId: id, rank: 2, nights: 10, wins: 4, losses: 5, profit: 0, rebuys: 0,
    longestWinStreak: 1, best: 10, worst: -10, avgSwing: 8, escapes: 0, bloom: 0, ...over,
  });

  it('crowns the boss, taxes the ATM, and never hands a card out twice', () => {
    const out = assignPersonas(
      [
        player('a', { rank: 1, profit: 90, rebuys: 1 }),
        player('b', { rank: 2, rebuys: 9 }),
        player('c', { rank: 3, rebuys: 2, nights: 2 }),
        player('d', { rank: 4, profit: -80, rebuys: 3 }),
      ],
      10
    );
    expect(out.get('a')?.id).toBe('boss');
    expect(out.get('b')).toEqual({ id: 'atm', value: 9 });
    expect(out.get('c')).toEqual({ id: 'ghost', value: 2, value2: 10 });
    expect(out.get('d')).toEqual({ id: 'sponsor', value: -80 });
    const ids = [...out.values()].map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('gives everyone a card, however ordinary the year', () => {
    const out = assignPersonas([player('a', { nights: 1, best: 0, worst: 0 }), player('b', { nights: 1, best: 0, worst: 0 })], 2);
    expect(out.size).toBe(2);
    expect([...out.values()].every((p) => p.id === 'regular')).toBe(true);
  });
});

describe('a points season', () => {
  const season = { kind: 'season' as const, id: 'league', label: 'League' };
  const runPoints = (all: WrappedSessionRow[], sessions = all) =>
    computeWrapped({
      sessions,
      belt: NO_BELT,
      period: season,
      nicknames: new Map(),
      take: 0,
      points: computeSeasonPoints(
        all.map((s) => ({
          sessionId: s.id,
          date: new Date(s.date),
          createdAt: new Date(s.createdAt),
          entries: s.entries,
        }))
      ),
    });
  // Bruno makes the most money on one huge night; Ana finishes above him on the other two.
  const nights = () => [
    night('2027-01-01', { a: 5, b: 0, c: -5 }),
    night('2027-01-08', { a: 5, b: 0, c: -5 }),
    night('2027-01-15', { a: -40, b: 100, c: -60 }, { buyIn: 100 }),
  ];

  it('orders, ranks and crowns by points', () => {
    const w = runPoints(nights());

    expect(w.scoring).toBe('POINTS');
    expect(w.players.map((p) => [p.playerId, p.rank, p.points, p.profit])).toEqual([
      ['a', 1, 8, -30],
      ['b', 2, 7, 100],
      ['c', 3, 3, -70],
    ]);
    expect(w.championId).toBe('a');
    expect(w.championIds).toEqual(['a']);
  });

  it('keeps personas about money: a leader who lost money is no boss', () => {
    const w = runPoints(nights());
    expect(w.players.map((p) => p.persona.id)).not.toContain('boss');

    const winner = runPoints([night('2027-01-01', { a: 5, b: 0, c: -5 })]).players[0];
    expect(winner.persona).toEqual({ id: 'boss', value: 5 });
  });

  it('names the points leader after each night', () => {
    const { race } = runPoints([
      night('2026-12-25', { b: 10, a: 0, c: -10 }),
      ...nights(),
    ]);

    // Level on points and nights won at the end, so Bruno's money decides it.
    expect(race.leaders).toEqual(['b', 'b', 'a', 'b']);
    expect(race.leadChanges).toBe(2);
    // The lines are still money.
    expect(race.series.find((s) => s.playerId === 'b')?.totals).toEqual([10, 10, 10, 110]);
  });

  it('takes two nights created at the same moment in the order points count them', () => {
    const [first, second] = [
      night('2027-01-01', { a: 5, b: 0, c: -5 }),
      night('2027-01-01', { a: -40, b: 100, c: -60 }, { buyIn: 100 }),
    ].map((n, i) => ({ ...n, id: `same-${i}`, createdAt: '2027-01-02T00:00:00.000Z' }));

    const { race } = runPoints([second, first]);
    expect(race.leaders).toEqual(['a', 'b']);
    expect(race.series.find((s) => s.playerId === 'b')?.totals).toEqual([0, 100]);
  });

  it('ranks the same nights by money in a money season', () => {
    const w = run(nights());

    expect(w.scoring).toBe('MONEY');
    expect(w.players.map((p) => [p.playerId, p.rank, p.points])).toEqual([
      ['b', 1, null],
      ['a', 2, null],
      ['c', 3, null],
    ]);
    expect(w.championIds).toEqual(['b']);
    expect(w.race.leaders).toEqual(['a', 'a', 'b']);
    expect(w.players[0].persona).toEqual({ id: 'boss', value: 100 });
  });

  it('shares a rank only when level on points, nights won and money', () => {
    const level = [night('2027-01-01', { a: 10, b: -10 }), night('2027-01-08', { a: -10, b: 10 })];
    expect(runPoints(level).championIds).toEqual(['a', 'b']);

    const split = [night('2027-01-01', { a: 10, b: -10 }), night('2027-01-08', { a: -15, b: 15 })];
    expect(runPoints(split).players.map((p) => [p.playerId, p.rank])).toEqual([['b', 1], ['a', 2]]);
  });

  it('hides a deactivated leader without moving anyone’s points', () => {
    const all = nights();
    const w = runPoints(all, filterRowsToActive(all, new Set(['b', 'c']), { dropEmpty: false }));

    expect(w.players.map((p) => [p.playerId, p.rank, p.points])).toEqual([['b', 1, 7], ['c', 2, 3]]);
    expect(w.race.leaders).toEqual(['b', 'b', 'b']);
  });
});
