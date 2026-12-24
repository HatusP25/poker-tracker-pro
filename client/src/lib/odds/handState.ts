import type { Card } from './cards';
import type { HoleCards } from './equity';

export const MAX_SEATS = 10;
const BOARD_SIZE = 5;

export interface Seat {
  playerId: string;
  cards: [Card | null, Card | null];
}

export type Slot = { seat: number; index: number } | { seat: 'board'; index: number };

export interface HandState {
  seats: Seat[];
  board: (Card | null)[];
  /** Where the next card goes. Null when every slot is full, or nobody is in. */
  active: Slot | null;
  /** The hand before the last tap that threw cards away, until another card goes in. */
  undo: HandState | null;
}

export type HandAction =
  | { type: 'toggleSeat'; playerId: string }
  | { type: 'select'; slot: Slot }
  | { type: 'pick'; card: Card }
  | { type: 'erase' }
  | { type: 'reset' }
  | { type: 'undo' };

export const emptyHand: HandState = { seats: [], board: new Array(BOARD_SIZE).fill(null), active: null, undo: null };

/** Slots in the order cards are entered: each player's two, then the board. */
const slotsOf = (state: HandState): Slot[] =>
  state.seats.length === 0
    ? []
    : [
        ...state.seats.flatMap((_, seat): Slot[] => [{ seat, index: 0 }, { seat, index: 1 }]),
        ...state.board.map((_, index): Slot => ({ seat: 'board', index })),
      ];

export const cardAt = (state: HandState, slot: Slot): Card | null =>
  slot.seat === 'board' ? state.board[slot.index] : state.seats[slot.seat].cards[slot.index];

export const isSameSlot = (a: Slot | null, b: Slot | null): boolean =>
  a !== null && b !== null && a.seat === b.seat && a.index === b.index;

export const usedCards = (state: HandState): Set<Card> =>
  new Set([...state.seats.flatMap((s) => s.cards), ...state.board].filter((c): c is Card => c !== null));

const withCard = (state: HandState, slot: Slot, card: Card | null): HandState =>
  slot.seat === 'board'
    ? { ...state, board: state.board.map((c, i) => (i === slot.index ? card : c)) }
    : {
        ...state,
        seats: state.seats.map((s, i) =>
          i === slot.seat ? { ...s, cards: s.cards.map((c, j) => (j === slot.index ? card : c)) as Seat['cards'] } : s
        ),
      };

const advance = (state: HandState): HandState => ({
  ...state,
  active: slotsOf(state).find((slot) => cardAt(state, slot) === null) ?? null,
});

export function handReducer(state: HandState, action: HandAction): HandState {
  switch (action.type) {
    case 'toggleSeat': {
      const seated = state.seats.find((s) => s.playerId === action.playerId);
      if (seated) {
        // A board means nothing without players, and would decide the next hand.
        if (state.seats.length === 1) return handReducer(state, { type: 'reset' });
        const losesCards = seated.cards.some((c) => c !== null);
        return advance({
          ...state,
          seats: state.seats.filter((s) => s !== seated),
          undo: losesCards ? { ...state, undo: null } : state.undo,
        });
      }
      if (state.seats.length >= MAX_SEATS) return state;
      return advance({ ...state, seats: [...state.seats, { playerId: action.playerId, cards: [null, null] }] });
    }
    case 'select':
      return { ...state, active: action.slot };
    case 'pick':
      if (!state.active || usedCards(state).has(action.card)) return state;
      return advance({ ...withCard(state, state.active, action.card), undo: null });
    case 'erase': {
      const slots = slotsOf(state);
      if (slots.length === 0) return state;
      if (state.active && cardAt(state, state.active) !== null) return withCard(state, state.active, null);
      // The slot is already empty (or there is none selected): step back to the last card.
      const from = state.active ? slots.findIndex((s) => isSameSlot(s, state.active)) : slots.length;
      const previous = slots.slice(0, from).reverse().find((s) => cardAt(state, s) !== null);
      return previous ? { ...withCard(state, previous, null), active: previous } : state;
    }
    case 'reset':
      return { ...emptyHand, undo: usedCards(state).size > 0 ? { ...state, undo: null } : null };
    case 'undo':
      return state.undo ?? state;
  }
}

export interface ReadyHand {
  hands: HoleCards[];
  /** The board up to its last complete street. */
  board: Card[];
}

/** What can be calculated now, or null until two or more hands are face up. */
export function readyHand(state: HandState): ReadyHand | null {
  if (state.seats.length < 2) return null;
  const hands: HoleCards[] = [];
  for (const { cards: [a, b] } of state.seats) {
    if (a === null || b === null) return null;
    hands.push([a, b]);
  }

  const gap = state.board.indexOf(null);
  const dealt = gap === -1 ? BOARD_SIZE : gap;
  return { hands, board: state.board.slice(0, dealt < 3 ? 0 : dealt) as Card[] };
}
