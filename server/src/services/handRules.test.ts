import { describe, it, expect } from 'vitest';
import { parseHandInput } from './handRules';

const NIGHT = ['ana', 'beto', 'caro'];
const hand = (over: Record<string, unknown> = {}) => ({
  board: '2s7d3c9hKs',
  seats: [
    { playerId: 'beto', cards: 'KcKd' },
    { playerId: 'ana', cards: 'AhAs' },
  ],
  allInStreet: 'preflop',
  pot: 80,
  ...over,
});
const parse = (over: Record<string, unknown> = {}) => parseHandInput(hand(over), NIGHT);

describe('parseHandInput', () => {
  it('keeps the facts of a good hand', () => {
    expect(parse()).toMatchObject({ allInStreet: 'preflop', pot: 80 });
    expect(JSON.parse(parse().seats).map((s: { playerId: string }) => s.playerId)).toEqual(['ana', 'beto']);
  });

  it('stores the same hand the same way however it was entered', () => {
    const other = parse({
      board: '3c2s7d9hKs',
      seats: [
        { playerId: 'ana', cards: 'AsAh' },
        { playerId: 'beto', cards: 'KdKc' },
      ],
    });
    expect([other.board, other.seats]).toEqual([parse().board, parse().seats]);
  });

  it('never reorders the turn and river, which would change the story', () => {
    expect(parse({ board: '2s7d3cKs9h' }).board).not.toBe(parse().board);
    expect(parse().board.slice(6)).toBe('9hKs');
  });

  it('takes no pot and no all-in', () => {
    expect(parse({ pot: undefined, allInStreet: null })).toMatchObject({ pot: null, allInStreet: null });
  });

  it('does not take a missing street for "no all-in"', () => {
    expect(() => parse({ allInStreet: undefined })).toThrow(/money went in/i);
  });

  it.each([
    ['an unfinished board', { board: '2s7d3c9h' }],
    ['a card that does not exist', { board: '2s7d3c9hXs' }],
    ['a board that is not text', { board: 5 }],
    ['a card twice', { board: '2s7d3c9hAs' }],
    ['one player', { seats: [{ playerId: 'ana', cards: 'AhAs' }] }],
    ['no seats', { seats: null }],
    ['an empty seat', { seats: [null, { playerId: 'ana', cards: 'AhAs' }] }],
    ['a player with one card', { seats: [{ playerId: 'ana', cards: 'Ah' }, { playerId: 'beto', cards: 'KcKd' }] }],
    ['the same player twice', { seats: [{ playerId: 'ana', cards: 'AhAs' }, { playerId: 'ana', cards: 'KcKd' }] }],
    ['somebody who was not there', { seats: [{ playerId: 'ana', cards: 'AhAs' }, { playerId: 'zoe', cards: 'KcKd' }] }],
    ['an unknown street', { allInStreet: 'showdown' }],
    ['an empty pot', { pot: 0 }],
    ['a negative pot', { pot: -5 }],
    ['a pot that is not a number', { pot: '80' }],
    ['an endless pot', { pot: Infinity }],
  ])('rejects %s', (_, over) => {
    expect(() => parse(over)).toThrow();
  });

  it('rejects a body that is not a hand at all', () => {
    expect(() => parseHandInput(undefined, NIGHT)).toThrow();
  });
});
