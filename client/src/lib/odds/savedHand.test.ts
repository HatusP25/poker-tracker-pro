import { describe, it, expect } from 'vitest';
import type { SavedHand } from '@/types';
import { parseCards, type Card } from './cards';
import { allStreets, type StreetOdds } from './equity';
import { handReducer, emptyHand, type HandState } from './handState';
import { biggestPotFirst, fromAllIn, handKey, handOfTheNight, savedKey, toReady, toSavedCards } from './savedHand';

const saved = (id: string, over: Partial<SavedHand> = {}): SavedHand => ({
  id,
  sessionId: 'n',
  board: '7d3c2s9hKs',
  seats: [
    { playerId: 'ana', name: 'Ana', nickname: null, cards: 'AsAh' },
    { playerId: 'beto', name: 'Beto', nickname: null, cards: 'KdKc' },
  ],
  allInStreet: 'preflop',
  pot: null,
  createdAt: `2026-12-27T0${id}:00:00.000Z`,
  ...over,
});
const oddsOf = (hands: SavedHand[]) =>
  new Map<string, StreetOdds[] | null>(hands.map((h) => [h.id, allStreets(toReady(h).hands, toReady(h).board)]));

const dealt = (order: string[], cards: string): HandState => {
  let state = emptyHand;
  for (const playerId of order) state = handReducer(state, { type: 'toggleSeat', playerId });
  for (const card of parseCards(cards) as Card[]) state = handReducer(state, { type: 'pick', card });
  return state;
};

describe('cards as text', () => {
  it('goes out and comes back as the same cards', () => {
    const state = dealt(['ana', 'beto'], 'As Ah Kd Kc 2s 7d 3c 9h Ts');
    const text = toSavedCards(state)!;
    expect(text.board).toBe('2s7d3c9hTs');
    expect(text.seats[1]).toEqual({ playerId: 'beto', cards: 'KdKc' });
    expect(toReady(text)).toEqual({ hands: [parseCards('As Ah'), parseCards('Kd Kc')], board: parseCards('2s 7d 3c 9h Ts') });
  });

  it('has nothing to save before the river', () => {
    expect(toSavedCards(dealt(['ana', 'beto'], 'As Ah Kd Kc 2s 7d 3c 9h'))).toBeNull();
  });
});

describe('handKey', () => {
  it('recognises a saved hand entered in another order', () => {
    const state = dealt(['beto', 'ana'], 'Kc Kd Ah As 2s 7d 3c 9h Ks');
    expect(handKey(state)).toBe(savedKey(saved('1')));
  });

  it('tells apart hands whose turn and river are swapped', () => {
    expect(savedKey(saved('1', { board: '7d3c2sKs9h' }))).not.toBe(savedKey(saved('1')));
  });
});

describe('fromAllIn', () => {
  const streets = oddsOf([saved('1')]).get('1')!;
  it('starts when the money went in', () => {
    expect(fromAllIn(streets, 'turn').map((s) => s.street)).toEqual(['turn', 'river']);
  });
  it('is the whole hand without an all-in', () => {
    expect(fromAllIn(streets, null)).toHaveLength(4);
  });
});

describe('biggestPotFirst', () => {
  it('sorts by pot, hands without one last, ties as they came', () => {
    const hands = [saved('1'), saved('2', { pot: 20 }), saved('3', { pot: 90 }), saved('4', { pot: 20 }), saved('5')];
    expect(biggestPotFirst(hands).map((h) => h.id)).toEqual(['3', '2', '4', '1', '5']);
  });
});

describe('handOfTheNight', () => {
  // Beto wins from 19% before the flop.
  const badBeat = saved('1');
  // Ana holds.
  const held = saved('2', { board: '7d3c2s9hJs' });
  // Everybody plays the board.
  const split = saved('3', { board: 'TsJsQsKsAs', seats: [{ ...held.seats[0], cards: '2h2c' }, { ...held.seats[1], cards: '3h3d' }] });
  const pick = (hands: SavedHand[]) => handOfTheNight(hands, oddsOf(hands));

  it('is the biggest pot, however dull', () => {
    expect(pick([{ ...badBeat, pot: 10 }, { ...held, pot: 80 }])).toBe('2');
    expect(pick([badBeat, { ...held, pot: 5 }])).toBe('2');
  });

  it('is the most dramatic when pots are equal or missing', () => {
    expect(pick([{ ...held, pot: 80 }, { ...badBeat, pot: 80 }])).toBe('1');
    expect(pick([split, held, badBeat])).toBe('1');
  });

  it('measures the drama from the all-in, not before', () => {
    // By the river Beto had it won: nothing dramatic about that.
    expect(pick([held, { ...badBeat, allInStreet: 'river' }])).toBe('2');
  });

  it('ranks a split last, and the earliest hand wins a dead heat', () => {
    expect(pick([split, held])).toBe('2');
    expect(pick([saved('5'), saved('4')])).toBe('4');
  });

  it('waits for the odds only when it needs them', () => {
    expect(handOfTheNight([badBeat, held], new Map())).toBeNull();
    expect(handOfTheNight([badBeat, { ...held, pot: 80 }], new Map())).toBe('2');
    expect(handOfTheNight([badBeat], new Map())).toBe('1');
    expect(handOfTheNight([], new Map())).toBeNull();
  });

  it('leaves out a hand whose odds failed, instead of waiting for ever', () => {
    const odds = oddsOf([held]);
    odds.set('1', null);
    expect(handOfTheNight([badBeat, held], odds)).toBe('2');
  });
});
