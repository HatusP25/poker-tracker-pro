import { describe, it, expect } from 'vitest';
import { parseCards } from './cards';
import { emptyHand, handReducer, readyHand, usedCards, type HandAction, type HandState } from './handState';

const run = (actions: HandAction[], from: HandState = emptyHand) => actions.reduce(handReducer, from);
const toggle = (playerId: string): HandAction => ({ type: 'toggleSeat', playerId });
const deal = (s: string): HandAction[] => parseCards(s).map((card) => ({ type: 'pick', card }));

describe('handReducer', () => {
  it('starts on the first player added', () => {
    expect(run([toggle('a'), toggle('b')]).active).toEqual({ seat: 0, index: 0 });
  });

  it('walks through every hand, then the board', () => {
    const s = run([toggle('a'), toggle('b'), ...deal('As Ah Kd Kc')]);
    expect(s.seats.map((x) => x.cards)).toEqual([parseCards('As Ah'), parseCards('Kd Kc')]);
    expect(s.active).toEqual({ seat: 'board', index: 0 });
    expect(run(deal('Ks 7d 2c 9h 3s'), s).active).toBeNull();
  });

  it('goes back for a player added after the cards were in', () => {
    const s = run([toggle('a'), toggle('b'), ...deal('As Ah Kd Kc'), toggle('c')]);
    expect(s.active).toEqual({ seat: 2, index: 0 });
  });

  it('ignores a card that is already in play', () => {
    const s = run([toggle('a'), toggle('b'), ...deal('As')]);
    expect(run(deal('As'), s)).toBe(s);
  });

  it('replaces the card in a selected slot and returns to the next empty one', () => {
    const s = run([
      toggle('a'), toggle('b'), ...deal('As Ah Kd'),
      { type: 'select', slot: { seat: 0, index: 1 } }, ...deal('Ad'),
    ]);
    expect(s.seats[0].cards).toEqual(parseCards('As Ad'));
    expect(s.active).toEqual({ seat: 1, index: 1 });
  });

  it('deletes the selected card, or steps back when the slot is empty', () => {
    const s = run([toggle('a'), toggle('b'), ...deal('As Ah Kd'), { type: 'erase' }]);
    expect(s.seats[1].cards).toEqual([null, null]);
    expect(s.active).toEqual({ seat: 1, index: 0 });
    const t = run([{ type: 'erase' }], s);
    expect(t.seats[0].cards[1]).toBeNull();
    expect(t.active).toEqual({ seat: 0, index: 1 });
  });

  it('deletes the river when the board is full', () => {
    const full = run([toggle('a'), toggle('b'), ...deal('As Ah Kd Kc Ks 7d 2c 9h 3s')]);
    const s = run([{ type: 'erase' }], full);
    expect(s.board[4]).toBeNull();
    expect(s.active).toEqual({ seat: 'board', index: 4 });
  });

  it('frees a removed player’s cards and keeps the cursor valid', () => {
    const s = run([toggle('a'), toggle('b'), ...deal('As Ah Kd'), toggle('b')]);
    expect(s.seats.map((x) => x.playerId)).toEqual(['a']);
    expect([...usedCards(s)]).toEqual(parseCards('As Ah'));
    expect(s.active).toEqual({ seat: 'board', index: 0 });
    expect(run([toggle('a')], s).active).toBeNull();
  });

  it('clears the board when the last player leaves', () => {
    const full = run([toggle('a'), toggle('b'), ...deal('As Ah Kd Kc Ks 7d 2c 9h 3s')]);
    const s = run([toggle('a'), toggle('b')], full);
    expect(s.seats).toEqual([]);
    expect(usedCards(s).size).toBe(0);
  });

  it('seats at most ten', () => {
    const s = run('abcdefghijk'.split('').map(toggle));
    expect(s.seats).toHaveLength(10);
  });

  it('starts over, and can take it back', () => {
    const before = run([toggle('a'), ...deal('As')]);
    const after = run([{ type: 'reset' }], before);
    expect(after).toEqual({ ...emptyHand, undo: before });
    expect(run([{ type: 'undo' }], after)).toEqual(before);
    expect(run([toggle('a'), { type: 'reset' }])).toEqual(emptyHand);
  });

  it('can bring back a player removed with their cards, until another card goes in', () => {
    const before = run([toggle('a'), toggle('b'), ...deal('As Ah Kd')]);
    const removed = run([toggle('b')], before);
    expect(run([{ type: 'undo' }], removed)).toEqual(before);
    expect(run(deal('2c'), removed).undo).toBeNull();
  });
});

describe('readyHand', () => {
  const both = [toggle('a'), toggle('b'), ...deal('As Ah Kd Kc')];

  it('needs two players with both cards', () => {
    expect(readyHand(run([toggle('a'), ...deal('As Ah')]))).toBeNull();
    expect(readyHand(run([toggle('a'), toggle('b'), ...deal('As Ah Kd')]))).toBeNull();
    expect(readyHand(run(both))?.board).toEqual([]);
  });

  it('keeps the last complete street while the flop is being entered', () => {
    expect(readyHand(run([...both, ...deal('Ks 7d')]))?.board).toEqual([]);
    expect(readyHand(run([...both, ...deal('Ks 7d 2c')]))?.board).toHaveLength(3);
    expect(readyHand(run([...both, ...deal('Ks 7d 2c 9h')]))?.board).toHaveLength(4);
  });

  it('stops at a gap in the board', () => {
    const s = run([
      ...both, ...deal('Ks 7d 2c 9h 3s'),
      { type: 'select', slot: { seat: 'board', index: 3 } }, { type: 'erase' },
    ]);
    expect(readyHand(s)?.board).toEqual(parseCards('Ks 7d 2c'));
  });
});
