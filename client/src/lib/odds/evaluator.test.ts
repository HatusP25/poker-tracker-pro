import { describe, it, expect } from 'vitest';
import { parseCards } from './cards';
import { describeHand, evaluate, evaluateCards } from './evaluator';

const score = (s: string) => evaluateCards(parseCards(s));

describe('evaluateCards', () => {
  it('orders every category', () => {
    const weakestToStrongest = [
      'As Kd Qh Js 9c', // high card
      '2s 2d 3h 4s 5c', // pair
      '3s 3d 2h 2s 4c', // two pair
      '2s 2d 2h 3s 4c', // trips
      'As 2d 3h 4s 5c', // wheel
      '2s 3s 4s 5s 7s', // flush
      '2s 2d 2h 3s 3c', // full house
      '2s 2d 2h 2c 3c', // quads
      'As 2s 3s 4s 5s', // steel wheel
      'As Ks Qs Js Ts', // royal
    ].map(score);
    expect([...weakestToStrongest].sort((a, b) => a - b)).toEqual(weakestToStrongest);
    expect(new Set(weakestToStrongest).size).toBe(10);
  });

  it('breaks ties on kickers, and only five cards count', () => {
    expect(score('As Ad Kh 7s 5c 3d 2h')).toBeGreaterThan(score('Ah Ac Qh 7s 5c 3d 2h'));
    // Sixth and seventh cards never decide a hand.
    expect(score('As Ad Kh Qs Jc 3d 2h')).toBe(score('Ah Ac Kd Qd Jh 5s 4h'));
  });

  it('ranks the wheel as the lowest straight', () => {
    expect(score('As 2d 3h 4s 5c')).toBeLessThan(score('2s 3d 4h 5s 6c'));
    expect(score('As 2d 3h 4s 5c 6d 9h')).toBe(score('2s 3d 4h 5s 6c'));
  });

  it('takes the best two of three pairs, kicker from the third or a side card', () => {
    expect(score('As Ad Kh Ks Qc Qd 2h')).toBe(score('Ah Ac Kd Kc Qh 4d 3h'));
    expect(score('3s 3d 2h 2s 4c 4d Ah')).toBe(score('4s 4h 3c 3h Ad'));
  });

  it('makes a full house out of two sets of trips', () => {
    expect(score('As Ad Ah Ks Kc Kd 2h')).toBe(score('As Ad Ah Ks Kc 3d 2h'));
  });

  it('plays the best kicker beside quads, even when it is paired', () => {
    expect(score('2s 2d 2h 2c Ks Kd 3h')).toBe(score('2s 2d 2h 2c Ks Qd 3h'));
  });

  it('does not call a flush plus a separate straight a straight flush', () => {
    expect(score('2s 3s 4s 5s 6d Ks 9h')).toBe(score('2s 3s 4s 5s Ks'));
  });

  it('prefers a lower straight flush over a higher plain flush', () => {
    expect(score('2s 3s 4s 5s 6s As Kd')).toBe(score('2s 3s 4s 5s 6s'));
  });

  it('agrees with the best of all 21 five-card hands, on 20,000 random deals', () => {
    let seed = 7;
    const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    for (let round = 0; round < 20000; round++) {
      const deal = new Set<number>();
      while (deal.size < 7) deal.add(random(52));
      const cards = [...deal];
      let best = 0;
      for (let i = 0; i < 7; i++)
        for (let j = i + 1; j < 7; j++)
          best = Math.max(best, evaluateCards(cards.filter((_, k) => k !== i && k !== j)));
      expect(evaluateCards(cards)).toBe(best);
    }
  });

  it('counts every category correctly over all 2,598,960 five-card hands', () => {
    const counts = new Array(9).fill(0);
    const m = [0, 0, 0, 0];
    const deal = (from: number, left: number) => {
      if (left === 0) {
        counts[evaluate(m[0], m[1], m[2], m[3]) >>> 26]++;
        return;
      }
      for (let c = from; c <= 52 - left; c++) {
        const suit = (c / 13) | 0;
        const bit = 1 << c % 13;
        m[suit] |= bit;
        deal(c + 1, left - 1);
        m[suit] &= ~bit;
      }
    };
    deal(0, 5);
    expect(counts).toEqual([1302540, 1098240, 123552, 54912, 10200, 5108, 3744, 624, 40]);
  });
});

describe('describeHand', () => {
  const name = (s: string) => describeHand(parseCards(s));

  it('names hole cards before the flop', () => {
    expect(name('As Ad')).toBe('Pocket aces');
    expect(name('6s 6d')).toBe('Pocket sixes');
    expect(name('Kd As')).toBe('Ace-king offsuit');
    expect(name('7s 2s')).toBe('Seven-deuce suited');
  });

  it('names made hands', () => {
    expect(name('As Kd 9h 7s 2c')).toBe('Ace high');
    expect(name('As Ad 9h 7s 2c')).toBe('Pair of aces');
    expect(name('As Ad Kh Ks 2c')).toBe('Two pair, aces and kings');
    expect(name('6s 6d 6h Ks 2c')).toBe('Three sixes');
    expect(name('As 2d 3h 4s 5c')).toBe('Straight to the five');
    expect(name('As Ks 9s 7s 2s')).toBe('Flush, ace high');
    expect(name('As Ad Ah Ks Kc')).toBe('Full house, aces over kings');
    expect(name('As Ad Ah Ac Kc')).toBe('Four aces');
    expect(name('9s 8s 7s 6s 5s')).toBe('Straight flush to the nine');
    expect(name('As Ks Qs Js Ts')).toBe('Royal flush');
  });
});
