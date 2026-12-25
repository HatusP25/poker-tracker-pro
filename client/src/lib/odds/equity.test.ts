import { describe, it, expect } from 'vitest';
import { parseCards, type Card } from './cards';
import { allStreets, streetOdds } from './equity';

const hands = (...h: string[]) => h.map((s) => parseCards(s) as [Card, Card]);
const board = (s: string) => parseCards(s);
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

describe('streetOdds', () => {
  it('counts every pre-flop board, matching published match-ups', () => {
    const sameSuits = streetOdds(hands('As Ah', 'Ks Kh'), []);
    expect(sameSuits.boards).toBe(1712304);
    expect(sameSuits.players[0].share).toBeCloseTo(0.8264, 4);
    expect(sum(sameSuits.players.map((p) => p.share))).toBeCloseTo(1, 10);
    // Kings with two suits of their own make more flushes.
    expect(streetOdds(hands('As Ah', 'Kd Kc'), []).players[0].share).toBeCloseTo(0.8126, 4);
  });

  it('counts splits as shares when both hold the same ranks', () => {
    const { players } = streetOdds(hands('As Kd', 'Ah Kc'), []);
    expect(players[0].share).toBeCloseTo(0.5, 2);
    expect(players[0].tie).toBeGreaterThan(0.9);
    expect(sum(players.map((p) => p.share))).toBeCloseTo(1, 10);
  });

  it('splits a board that plays for everyone', () => {
    const { players } = streetOdds(hands('2s 3d', '4h 5c', '6d 7c'), board('As Ks Qs Js Ts'));
    for (const p of players) {
      expect(p.share).toBeCloseTo(1 / 3, 10);
      expect(p.win).toBe(0);
      expect(p.tie).toBe(1);
    }
  });

  it('is certain on the river', () => {
    const { players, boards } = streetOdds(hands('As Ah', 'Kd Kc'), board('Ks 7d 2c 9h 3s'));
    expect(boards).toBe(1);
    expect(players.map((p) => p.share)).toEqual([0, 1]);
    expect(players[1].hand).toBe('Three kings');
  });

  it('reports a dead hand as exactly zero', () => {
    const { players } = streetOdds(hands('As Ah', 'Kd Kc'), board('Ac 7d 2c'));
    expect(players[1].share).toBeGreaterThan(0); // running kings still get there
    const turn = streetOdds(hands('As Ah', 'Kd Kc'), board('Ac 7d 2c 3h'));
    expect(turn.players[1].share).toBe(0);
  });

  it('lists the next cards that put the player behind in front', () => {
    // Nut flush draw against top set on the turn: 9 hearts minus the 2 pairing the board.
    const { players } = streetOdds(hands('Kd Kc', 'Ah Qh'), board('Ks 7h 2h 9c'));
    expect(players[1].outs).toHaveLength(9 - 2 + 0);
    expect(players[1].share).toBeCloseTo(7 / 44, 10);
    expect(players[0].outs).toEqual([]);
  });

  it('does not count a card that only ties as an out', () => {
    // Same ace-king; only a third running spade-suited turn or river separates them.
    const { players } = streetOdds(hands('As Kd', 'Ah Kc'), board('2s 7s 9s 3d'));
    expect(players[0].outs.every((c) => c < 13)).toBe(true); // spades only
    expect(players[1].outs).toEqual([]);
  });

  it('has no outs before the flop or on the river', () => {
    expect(streetOdds(hands('As Ah', 'Kd Kc'), []).players[1].outs).toEqual([]);
    expect(streetOdds(hands('As Ah', 'Kd Kc'), board('2s 3d 7c 9h Jc')).players[1].outs).toEqual([]);
  });

  it('does not depend on the order of the players', () => {
    const a = streetOdds(hands('As Kd', '7h 7c', 'Js Ts'), board('Qs 7d 2s'));
    const b = streetOdds(hands('Js Ts', 'As Kd', '7h 7c'), board('Qs 7d 2s'));
    expect(b.players.map((p) => p.share)).toEqual([2, 0, 1].map((i) => a.players[i].share));
  });
});

describe('allStreets', () => {
  it('returns one entry per completed street', () => {
    const h = hands('As Ah', 'Kd Kc');
    expect(allStreets(h, board('Ks 7d 2c 9h 3s')).map((s) => s.street)).toEqual([
      'preflop', 'flop', 'turn', 'river',
    ]);
    expect(allStreets(h, board('Ks 7d 2c')).map((s) => s.street)).toEqual(['preflop', 'flop']);
  });
});
