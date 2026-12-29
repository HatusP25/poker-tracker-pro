import { describe, it, expect } from 'vitest';
import type { SeasonPoints, Session } from '@/types';
import { buildPointsRace, buildRankRace, floorKey, focusRankRace, raceHeadline } from './rankRace';

/**
 * A night. `results` is `[playerId, name, profit]`; the buy-in is fixed at 100
 * and the cash-out derived, because the race only ever cares about profit and
 * spelling both columns out in every fixture buries the point.
 */
const night = (
  id: string,
  date: string,
  results: Array<[string, string, number]>,
  overrides: Partial<Session> = {}
): Session =>
  ({
    id,
    groupId: 'g1',
    date: `${date}T00:00:00.000Z`,
    startTime: null,
    endTime: null,
    location: null,
    notes: null,
    photoUrls: null,
    status: 'COMPLETED',
    deletedAt: null,
    createdAt: `${date}T00:00:00.000Z`,
    updatedAt: `${date}T00:00:00.000Z`,
    entries: results.map(([playerId, name, profit], i) => ({
      id: `${id}-e${i}`,
      sessionId: id,
      playerId,
      buyIn: 100,
      cashOut: 100 + profit,
      createdAt: `${date}T00:00:00.000Z`,
      updatedAt: `${date}T00:00:00.000Z`,
      player: { id: playerId, name },
    })),
    ...overrides,
  }) as unknown as Session;

describe('buildRankRace', () => {
  it('ranks players by cumulative profit after every night, 1 = leader', () => {
    const race = buildRankRace([
      night('s1', '2026-01-01', [
        ['a', 'Alice', 50],
        ['b', 'Bob', -50],
      ]),
      night('s2', '2026-01-08', [
        ['a', 'Alice', -80],
        ['b', 'Bob', 80],
      ]),
    ]);

    expect(race.rows).toHaveLength(2);
    // After night one Alice is up 50 and leads; after night two Bob is up 30.
    expect(race.rows[0]).toMatchObject({ date: '2026-01-01T00:00:00.000Z', a: 1, b: 2 });
    expect(race.rows[1]).toMatchObject({ a: 2, b: 1 });
  });

  it('excludes in-progress nights, where every cash-out is still zero', () => {
    const race = buildRankRace([
      night('s1', '2026-01-01', [
        ['a', 'Alice', 50],
        ['b', 'Bob', -50],
      ]),
      // A live table: cash-outs are 0, so both players read as -100.
      night('s2', '2026-01-08', [
        ['a', 'Alice', -100],
        ['b', 'Bob', -100],
      ], { status: 'IN_PROGRESS' }),
    ]);

    expect(race.rows).toHaveLength(1);
    expect(race.nights).toBe(1);
  });

  it('treats a night with no status field as completed', () => {
    const race = buildRankRace([
      night('s1', '2026-01-01', [['a', 'Alice', 50]], { status: undefined }),
    ]);

    expect(race.rows).toHaveLength(1);
  });

  it('orders by date regardless of the order it was handed', () => {
    const race = buildRankRace([
      night('s2', '2026-02-01', [['a', 'Alice', 10]]),
      night('s1', '2026-01-01', [['a', 'Alice', 90]]),
    ]);

    expect(race.rows.map((r) => r.date)).toEqual([
      '2026-01-01T00:00:00.000Z',
      '2026-02-01T00:00:00.000Z',
    ]);
  });

  it('leaves a player unranked on the nights before they first played', () => {
    const race = buildRankRace([
      night('s1', '2026-01-01', [['a', 'Alice', 50]]),
      night('s2', '2026-01-08', [
        ['a', 'Alice', -10],
        ['b', 'Bob', 10],
      ]),
    ]);

    expect(race.rows[0].b).toBeUndefined();
    expect(race.rows[1].b).toBe(2);
  });

  it('reports how many nights the current leader has held first place', () => {
    const race = buildRankRace([
      night('s1', '2026-01-01', [
        ['a', 'Alice', 50],
        ['b', 'Bob', -50],
      ]),
      night('s2', '2026-01-08', [
        ['a', 'Alice', -80],
        ['b', 'Bob', 80],
      ]),
      night('s3', '2026-01-15', [
        ['a', 'Alice', 5],
        ['b', 'Bob', -5],
      ]),
    ]);

    // Bob took the lead on night two and kept it through night three.
    expect(race.leader).toEqual({ playerId: 'b', playerName: 'Bob', nights: 2, nightsAtTop: 2 });
  });

  it('lists players in final standing order', () => {
    const race = buildRankRace([
      night('s1', '2026-01-01', [
        ['a', 'Alice', -20],
        ['b', 'Bob', 60],
        ['c', 'Cara', -40],
      ]),
    ]);

    expect(race.players.map((p) => p.id)).toEqual(['b', 'a', 'c']);
    expect(race.players.map((p) => p.finalRank)).toEqual([1, 2, 3]);
    expect(race.players[0].name).toBe('Bob');
  });

  it('breaks ties by name so the same history always draws the same chart', () => {
    const race = buildRankRace([
      night('s1', '2026-01-01', [
        ['z', 'Zoe', 0],
        ['a', 'Alice', 0],
      ]),
    ]);

    expect(race.rows[0]).toMatchObject({ a: 1, z: 2 });
  });

  it('returns nothing to draw for an empty history', () => {
    const race = buildRankRace([]);

    expect(race.rows).toEqual([]);
    expect(race.players).toEqual([]);
    expect(race.leader).toBeNull();
    expect(race.nights).toBe(0);
  });

  it('ignores a completed night with no entries rather than drawing a blank column', () => {
    const race = buildRankRace([
      night('s1', '2026-01-01', [['a', 'Alice', 10]]),
      night('s2', '2026-01-08', []),
    ]);

    expect(race.rows).toHaveLength(1);
  });
});

/** Seven players, one night each, finishing in name order a..g (a up 70 … g up 10). */
const sevenPlayerNight = (id: string, date: string, profits: number[]) =>
  night(
    id,
    date,
    profits.map((profit, i): [string, string, number] => [
      String.fromCharCode(97 + i),
      String.fromCharCode(65 + i),
      profit,
    ])
  );

describe('focusRankRace', () => {
  it('passes a small group through untouched', () => {
    const race = buildRankRace([
      night('s1', '2026-01-01', [
        ['a', 'Alice', 50],
        ['b', 'Bob', -50],
      ]),
    ]);

    const focused = focusRankRace(race, 5);

    expect(focused.players.map((p) => p.id)).toEqual(['a', 'b']);
    expect(focused.hiddenCount).toBe(0);
    expect(focused.floorRank).toBeNull();
    expect(focused.rows[0]).toMatchObject({ a: 1, b: 2 });
  });

  it('keeps only the current top five', () => {
    const race = buildRankRace([sevenPlayerNight('s1', '2026-01-01', [70, 60, 50, 40, 30, 20, 10])]);

    const focused = focusRankRace(race, 5);

    expect(focused.players.map((p) => p.id)).toEqual(['a', 'b', 'c', 'd', 'e']);
    expect(focused.hiddenCount).toBe(2);
    expect(focused.floorRank).toBe(6);
    // Players outside the focus are not drawn at all.
    expect(focused.rows[0].f).toBeUndefined();
    expect(focused.rows[0].g).toBeUndefined();
  });

  it('rests a contender on the floor on nights they were outside the top five, keeping the true rank', () => {
    const race = buildRankRace([
      // Night one: g is last (#7).
      sevenPlayerNight('s1', '2026-01-01', [70, 60, 50, 40, 30, 20, 10]),
      // Night two: g wins big and finishes the history on top.
      sevenPlayerNight('s2', '2026-01-08', [0, 0, 0, 0, 0, 0, 500]),
    ]);

    const focused = focusRankRace(race, 5);

    expect(focused.players[0].id).toBe('g');
    expect(focused.rows[0].g).toBe(6);
    expect(focused.rows[0]['rank:g']).toBe(7);
    expect(focused.rows[1].g).toBe(1);
    expect(focused.rows[1]['rank:g']).toBe(1);
  });

  it('leaves a contender unranked before their first night', () => {
    const race = buildRankRace([
      sevenPlayerNight('s1', '2026-01-01', [70, 60, 50, 40, 30, 20]),
      sevenPlayerNight('s2', '2026-01-08', [0, 0, 0, 0, 0, 0, 500]),
    ]);

    const focused = focusRankRace(race, 5);

    expect(focused.rows[0].g).toBeUndefined();
    expect(focused.rows[0]['rank:g']).toBeUndefined();
  });

  it('keeps the leader streak and night count of the full race', () => {
    const race = buildRankRace([sevenPlayerNight('s1', '2026-01-01', [70, 60, 50, 40, 30, 20, 10])]);

    const focused = focusRankRace(race, 5);

    expect(focused.leader).toEqual(race.leader);
    expect(focused.nights).toBe(1);
  });

  it('splits a long stretch outside the top five onto a separate floor series', () => {
    const lastPlace = [70, 60, 50, 40, 30, 20, 10];
    const race = buildRankRace([
      sevenPlayerNight('s1', '2026-01-01', lastPlace),
      sevenPlayerNight('s2', '2026-01-08', lastPlace),
      sevenPlayerNight('s3', '2026-01-15', lastPlace),
      sevenPlayerNight('s4', '2026-01-22', [0, 0, 0, 0, 0, 0, 2000]),
    ]);

    const focused = focusRankRace(race, 5);

    // The main line only touches the floor next to a night in the top five,
    // so the drop-out and climb-back slopes still draw.
    expect(focused.rows.map((r) => r.g)).toEqual([undefined, undefined, 6, 1]);
    // The faint floor series covers the whole stretch.
    expect(focused.rows.map((r) => r[floorKey('g')])).toEqual([6, 6, 6, undefined]);
    expect(focused.rows.map((r) => r['rank:g'])).toEqual([7, 7, 7, 1]);
  });
});

describe('raceHeadline', () => {
  const leader = (nights: number, nightsAtTop: number) => ({
    playerId: 'a',
    playerName: 'Fede',
    nights,
    nightsAtTop,
  });

  it('falls back when there is no leader', () => {
    expect(raceHeadline(null, 0)).toBe('The race so far');
  });

  it('calls a fresh lead', () => {
    expect(raceHeadline(leader(1, 1), 4)).toBe('Fede just took #1');
  });

  it('counts an unbroken reign', () => {
    expect(raceHeadline(leader(4, 4), 9)).toBe('Fede has held #1 for 4 nights');
  });

  it('credits a returning leader with all their nights on top', () => {
    expect(raceHeadline(leader(2, 8), 15)).toBe('Fede is back on top · #1 on 8 of 15 nights');
  });
});

describe('buildPointsRace', () => {
  const row = (playerId: string, playerName: string, isActive = true) =>
    ({ playerId, playerName, isActive }) as SeasonPoints['table'][number];
  const ordered = (sessionId: string, order: string[]) =>
    ({ sessionId, huntedId: null, players: [], order }) as SeasonPoints['nights'][number];

  // By money Alice leads both nights; the server's points say otherwise.
  const sessions = [
    night('s2', '2026-01-08', [['a', 'Alice', 80], ['b', 'Bob', -80]]),
    night('s1', '2026-01-08', [['a', 'Alice', 50], ['b', 'Bob', -50], ['x', 'Xan', 0]]),
  ];

  it('draws the order the server sent, night by night', () => {
    const race = buildPointsRace(sessions, {
      nights: [ordered('s1', ['a', 'b']), ordered('s2', ['b', 'a'])],
      table: [row('b', 'Bob'), row('a', 'Alice')],
    });
    expect(race.rows).toEqual([
      { date: '2026-01-08T00:00:00.000Z', a: 1, b: 2 },
      { date: '2026-01-08T00:00:00.000Z', b: 1, a: 2 },
    ]);
    expect(race.players).toEqual([
      { id: 'b', name: 'Bob', finalRank: 1 },
      { id: 'a', name: 'Alice', finalRank: 2 },
    ]);
    expect(race.leader).toMatchObject({ playerId: 'b', nights: 1 });
    expect(race.nights).toBe(2);
  });

  it('hides a deactivated player and closes the gap', () => {
    const race = buildPointsRace(sessions, {
      nights: [ordered('s1', ['x', 'a', 'b'])],
      table: [row('x', 'Xan', false), row('a', 'Alice'), row('b', 'Bob')],
    });
    expect(race.rows).toEqual([{ date: '2026-01-08T00:00:00.000Z', a: 1, b: 2 }]);
    expect(race.players.map((p) => p.id)).toEqual(['a', 'b']);
  });

  it('is empty before the first night', () => {
    expect(buildPointsRace(sessions, { nights: [], table: [] }).leader).toBeNull();
    expect(buildPointsRace(sessions, { nights: [], table: [] }).rows).toEqual([]);
  });
});
