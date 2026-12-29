import { describe, it, expect } from 'vitest';
import type { WrappedPlayer, WrappedResponse } from '@/types';
import { roasts } from './roast';

const money = (v: number) => `$${Math.abs(v)}`;
const day = (i: number) => `2026-${String(i + 1).padStart(2, '0')}-01T00:00:00.000Z`;

/** A whole year from each player's night-by-night results. */
const year = (
  results: Record<string, (number | null)[]>,
  over: Partial<WrappedResponse> = {},
  rebuys: Record<string, number> = {}
): WrappedResponse => {
  const nights = Object.values(results)[0].length;
  const dates = Array.from({ length: nights }, (_, i) => day(i));
  const sum = (rs: (number | null)[]) => rs.reduce<number>((t, r) => t + (r ?? 0), 0);
  const fact = (playerId: string, i: number) => ({
    playerId, sessionId: `s${i}`, date: dates[i], value: results[playerId][i]!, buyIn: 20, rebuys: 0,
  });
  const extreme = (id: string, pick: (a: number, b: number) => boolean, keep: (v: number) => boolean) => {
    let at = -1;
    results[id].forEach((r, i) => {
      if (r !== null && keep(r) && (at < 0 || pick(r, results[id][at]!))) at = i;
    });
    return at < 0 ? null : fact(id, at);
  };
  const ids = Object.keys(results).sort((a, b) => sum(results[b]) - sum(results[a]));
  const players: WrappedPlayer[] = ids.map((id) => ({
    playerId: id, name: id, nickname: null,
    rank: ids.findIndex((o) => sum(results[o]) === sum(results[id])) + 1,
    nights: results[id].filter((r) => r !== null).length,
    wins: 0, losses: 0, profit: sum(results[id]), points: null, rebuys: rebuys[id] ?? 0,
    longestWinStreak: 0, longestLossStreak: 0, results: results[id],
    bestNight: extreme(id, (a, b) => a > b, (v) => v > 0),
    worstNight: extreme(id, (a, b) => a < b, (v) => v < 0),
    nemesis: null, favourite: null, persona: { id: 'regular', value: 1 },
  }));
  const king = [...players].sort((a, b) => b.rebuys - a.rebuys)[0];
  const worst = players.map((p) => p.worstNight).filter((w) => w !== null).sort((a, b) => a.value - b.value);
  const seats = players.reduce((t, p) => t + p.nights, 0);
  return {
    group: { id: 'g', name: 'G', currency: 'USD' }, periods: [],
    period: { kind: 'year', id: '2026', label: '2026' },
    totals: { nights, pot: seats * 20, rebuys: 0, seats, players: ids.length, take: 0 },
    firstNight: null, lastNight: null, months: [], biggestPot: null,
    rebuyKing: king.rebuys > 0 ? { playerId: king.playerId, value: king.rebuys } : null,
    race: {
      dates, leadChanges: 0, leaders: [],
      series: ids.map((playerId) => ({ playerId, totals: results[playerId].map((_, i) => sum(results[playerId].slice(0, i + 1))) })),
    },
    bestNight: null, worstNight: worst[0] ?? null, worstTies: [], hotStreak: null, coldStreak: null,
    rivalry: null, belt: null, scoring: 'MONEY', championId: ids[0], championIds: [ids[0]], players, ...over,
  };
};

const chargeOf = (d: WrappedResponse, id: string) => roasts(d, money).find((c) => c.playerId === id)!;

describe('roasts', () => {
  it('charges everybody, and never twice with the same thing', () => {
    const d = year(
      { ana: [30, 20, 10, 10], bo: [-40, 5, -10, -10], caro: [-10, -15, 0, -5], dani: [20, -10, 0, 5] },
      {}, { caro: 6 }
    );
    const all = roasts(d, money);
    expect(all.map((c) => c.playerId).sort()).toEqual(['ana', 'bo', 'caro', 'dani']);
    expect(new Set(all.map((c) => c.id)).size).toBe(4);
  });

  it('saves whoever got fucked up the worst for last', () => {
    const d = year({ ana: [30, 20, 10], bo: [-60, 30, 5], caro: [30, -50, -15] });
    const all = roasts(d, money);
    expect(all[all.length - 1]).toMatchObject({ playerId: 'bo', id: 'fucked' });
    expect(all[all.length - 1].line).toContain('$60');
  });

  it('finds somebody giving money away even when last place is already taken', () => {
    // Bo is both last and the worst night, so the biggest loser left gets it.
    const d = year({ ana: [60, 40, 30], bo: [-80, -5, -5], caro: [10, -20, -15], dani: [10, -15, -10] });
    expect(chargeOf(d, 'bo').id).toBe('fucked');
    expect(chargeOf(d, 'caro')).toMatchObject({ id: 'giveaway' });
    expect(chargeOf(d, 'caro').line).toContain('$25');
  });

  it('does not spare the champion', () => {
    const d = year({ ana: [30, 20, 10], bo: [-30, -20, -10] });
    expect(chargeOf(d, 'ana')).toMatchObject({ id: 'insufferable' });
  });

  it('charges a points champion with the points, in profit or not', () => {
    const d = year({ ana: [30, 20, 10], bo: [-25, -10, 5], caro: [-5, -10, -15] }, {
      scoring: 'POINTS', championId: 'bo', championIds: ['bo'], worstNight: null,
    });
    d.players.find((p) => p.playerId === 'bo')!.points = 34;
    // The money leader is not accused of winning anything.
    expect(chargeOf(d, 'ana').id).not.toBe('insufferable');
    d.players.find((p) => p.playerId === 'caro')!.profit = -40;
    expect(chargeOf(d, 'bo')).toMatchObject({
      id: 'insufferable',
      line: 'Won it with 34 pts. We’re going to hear about it until we die.',
    });
  });

  it('only calls it a hit and run if they got away with something', () => {
    const base = { ana: [50, 5, 5, 5, 5], bo: [-70, 5, 5, 5, 5] };
    expect(chargeOf(year({ ...base, caro: [null, null, null, null, 20] }), 'caro').id).toBe('hit-and-run');
    const lost = chargeOf(year({ ...base, caro: [null, null, null, null, -5] }), 'caro');
    expect(lost.id).not.toBe('hit-and-run');
  });

  it('never accuses a tied leader of winning', () => {
    const d = year({ ana: [10, -5], bo: [-5, 10] }, { championIds: ['ana', 'bo'] });
    expect(roasts(d, money).map((c) => c.id)).not.toContain('insufferable');
  });

  it('has something for the player with nothing to be ashamed of', () => {
    const d = year({ ana: [1, 1], bo: [0, 0], caro: [0, 0] }, { worstNight: null });
    expect(roasts(d, money)).toHaveLength(3);
    for (const c of roasts(d, money)) {
      expect(c.title.length).toBeGreaterThan(5);
      expect(c.line).not.toMatch(/undefined|NaN|null/);
    }
  });
});
