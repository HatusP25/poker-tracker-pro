import { describe, it, expect } from 'vitest';
import type { WrappedPlayer, WrappedResponse } from '@/types';
import {
  absence, championLine, credits, finalFigure, heroOrZero, leadSince, missedWinners, namedLines, places, richest, whatIf,
} from './facts';

const p = (playerId: string, rank: number, results: (number | null)[]): WrappedPlayer => ({
  playerId, name: playerId.toUpperCase(), nickname: null, rank,
  nights: results.filter((r) => r !== null).length, wins: 0, losses: 0,
  profit: results.reduce((t: number, r) => t + (r ?? 0), 0), points: null, rebuys: 0,
  longestWinStreak: 0, longestLossStreak: 0, results, bestNight: null, worstNight: null,
  nemesis: null, favourite: null, persona: { id: 'regular', value: 1 },
});

const of = (players: WrappedPlayer[], over: Partial<WrappedResponse> = {}): WrappedResponse => {
  const n = players[0]?.results.length ?? 0;
  const dates = Array.from({ length: n }, (_, i) => `2026-${String(i + 1).padStart(2, '0')}-01T00:00:00.000Z`);
  return {
    group: { id: 'g', name: 'G', currency: 'USD' }, periods: [],
    period: { kind: 'year', id: '2026', label: '2026' },
    totals: { nights: n, pot: 100, rebuys: 0, seats: 0, players: players.length, take: 0 },
    firstNight: null, lastNight: null, months: [], biggestPot: null, rebuyKing: null,
    race: { dates, series: [], leaders: dates.map(() => 'a'), leadChanges: 0 },
    bestNight: null, worstNight: null, worstTies: [], hotStreak: null, coldStreak: null,
    rivalry: null, belt: null, scoring: 'MONEY', championId: 'a', championIds: ['a'], players, ...over,
  };
};

describe('places', () => {
  it('groups ties and stops at third', () => {
    const d = of([p('a', 1, [1]), p('b', 2, [0]), p('c', 2, [0]), p('d', 4, [-1])]);
    expect(places(d.players)).toEqual([{ place: 1, ids: ['a'] }, { place: 2, ids: ['b', 'c'] }]);
  });
});

describe('heroOrZero', () => {
  it('finds whoever keeps finishing first and last', () => {
    const d = of([p('a', 1, [10, 10, -20, -20, 10]), p('b', 2, [0, -2, 10, 10, 0]), p('c', 3, [-10, -8, 10, 10, -10])]);
    expect(heroOrZero(d)).toEqual({ playerId: 'a', tops: 3, bottoms: 2 });
  });
  it('stays quiet about a champion who is simply good', () => {
    expect(heroOrZero(of([p('a', 1, [10, 10, 10]), p('b', 2, [-10, -10, -10])]))).toBeNull();
  });
});

describe('whatIf', () => {
  it('finds the night that made the champion', () => {
    const d = of([p('a', 1, [40, -5, -5]), p('b', 2, [-40, 35, 5])]);
    // Without the first night b is +40 to a's -10.
    expect(whatIf(d)).toEqual({ date: d.race.dates[0], championId: 'b' });
  });
  it('is null when nothing would have changed it, or the top is tied', () => {
    expect(whatIf(of([p('a', 1, [40, 40]), p('b', 2, [-40, -40])]))).toBeNull();
    expect(whatIf(of([p('a', 1, [4, 0]), p('b', 1, [0, 4])], { championIds: ['a', 'b'] }))).toBeNull();
  });
});

/** Points decide it: a won the season, b took the money. */
const byPoints = (points: number[], profits: number[], over: Partial<WrappedResponse> = {}) =>
  of(
    ['a', 'b', 'c'].slice(0, points.length).map((id, i) => ({ ...p(id, i + 1, [profits[i], 0]), points: points[i] })),
    { scoring: 'POINTS', ...over }
  );
const money = (v: number, signed?: boolean) => `${v < 0 ? '-' : signed && v > 0 ? '+' : ''}$${Math.abs(v)}`;

describe('a season decided by points', () => {
  it('never claims that erasing a night would have changed the champion', () => {
    const players = [p('a', 1, [40, -5, -5]), p('b', 2, [-40, 35, 5])];
    expect(whatIf(of(players))).not.toBeNull();
    expect(whatIf(of(players, { scoring: 'POINTS' }))).toBeNull();
  });

  it('gives the final figure in what decided it', () => {
    const d = byPoints([34, 30.5], [-20, 90]);
    expect(finalFigure(d, d.players[0], money)).toBe('34 pts');
    expect(finalFigure(d, d.players[1], money)).toBe('30.5 pts');
    expect(finalFigure({ ...d, scoring: 'MONEY' }, d.players[1], money)).toBe('+$90');
  });

  it('knows who took the money, ties included, and nobody when nobody is up', () => {
    expect(richest(byPoints([34, 30, 20], [-20, 90, 5]))).toEqual(['b']);
    expect(richest(byPoints([34, 30, 20], [-20, 90, 90]))).toEqual(['b', 'c']);
    expect(richest(byPoints([34, 30], [0, -4]))).toEqual([]);
  });
});

describe('namedLines', () => {
  const race = {
    dates: [], leaders: [], leadChanges: 0,
    series: ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((playerId) => ({ playerId, totals: [] })),
  };
  it('names the first five, and anyone the words beside it name', () => {
    expect([...namedLines(race)]).toEqual(['a', 'b', 'c', 'd', 'e']);
    expect([...namedLines(race, { also: ['g'] })]).toEqual(['a', 'b', 'c', 'd', 'e', 'g']);
    expect([...namedLines(race, { also: ['b'] })]).toEqual(['a', 'b', 'c', 'd', 'e']);
  });
  it('names only the player being followed', () => {
    expect([...namedLines(race, { focus: 'f' })]).toEqual(['f']);
  });
});

describe('championLine', () => {
  it('counts the margin in points', () => {
    expect(championLine(byPoints([34, 30.5], [-20, 90]), money)).toBe('34 pts, and 3.5 pts clear of everybody else');
  });
  it('says when a tiebreak decided it', () => {
    expect(championLine(byPoints([34, 34, 20], [5, 1, 0]), money)).toBe('34 pts, level with B, and it took a fucking tiebreak');
    expect(championLine(byPoints([34, 34, 34], [5, 1, 0]), money)).toBe('34 pts, level with B and C, and it took a fucking tiebreak');
  });
  it('shares a title that nothing could split', () => {
    const d = byPoints([34, 34], [5, 5], { championIds: ['a', 'b'] });
    d.players[1].rank = 1;
    expect(championLine(d, money)).toBe('Nothing between them: 34 pts each');
  });
  it('says what it always said when money decides', () => {
    const [a, b] = [p('a', 1, [40, 0]), p('b', 2, [30, 0])];
    expect(championLine(of([a, b]), money)).toBe('+$40, and $10 clear of everybody else');
    expect(championLine(of([a]), money)).toBe('+$40 over 2 nights');
    expect(championLine(of([a, { ...a, playerId: 'b' }], { championIds: ['a', 'b'] }), money)).toBe('Nothing between them: +$40 each');
  });
});

describe('leadSince', () => {
  it('dates the last time the lead was taken', () => {
    const d = of([p('a', 1, [0, 0, 0, 0])]);
    d.race.leaders = ['b', 'a', 'b', 'a'];
    expect(leadSince(d)).toEqual({ index: 3, date: d.race.dates[3] });
    d.race.leaders = ['a', 'a', 'a', 'a'];
    expect(leadSince(d)).toEqual({ index: 0, date: d.race.dates[0] });
  });
});

describe('absence and missed nights', () => {
  it('measures the longest gap somebody came back from', () => {
    const d = of([p('a', 1, [1, 1, 1, 1]), p('b', 2, [1, null, null, 1])]);
    expect(absence(d)).toMatchObject({ playerId: 'b' });
    expect(absence(d)!.days).toBe(90);
  });
  it('counts who won while you were out', () => {
    const d = of([p('a', 1, [10, 10, -5]), p('b', 2, [-10, -10, 5]), p('c', 3, [null, null, 0])]);
    expect(missedWinners(d, 'c')).toEqual({ byNight: ['a', 'a', null], top: { playerId: 'a', nights: 2 } });
    expect(missedWinners(d, 'a').top).toBeNull();
  });
});

describe('credits', () => {
  it('only credits what happened', () => {
    const roles = credits(of([p('a', 1, [1, 1]), p('b', 2, [-1, -1])])).map((c) => c.role);
    expect(roles).toContain('Produced by');
    expect(roles).not.toContain('Financing');
    expect(roles).not.toContain('Special appearance by');
  });
});
