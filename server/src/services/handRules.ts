import { round } from '../utils/calculations';
import { ValidationError } from '../utils/validators';

export const ALL_IN_STREETS = ['preflop', 'flop', 'turn', 'river'] as const;
export type AllInStreet = (typeof ALL_IN_STREETS)[number];

/** A seat as stored in `SavedHand.seats`. */
export interface HandSeat {
  playerId: string;
  /** Two cards, e.g. "AsAh". */
  cards: string;
}

/** The columns of a new `SavedHand`, already in their fixed order. */
export interface HandInput {
  board: string;
  seats: string;
  allInStreet: AllInStreet | null;
  pot: number | null;
}

const RANKS = '23456789TJQKA';
const SUITS = 'shdc';
const MIN_SEATS = 2;
const MAX_SEATS = 10;

const splitCards = (text: unknown, count: number, what: string): string[] => {
  const cards = typeof text === 'string' ? (text.match(/[2-9TJQKA][shdc]/g) ?? []) : [];
  if (cards.length !== count || cards.join('') !== text) {
    throw new ValidationError(`${what} needs exactly ${count} valid cards`);
  }
  return cards;
};

/** Highest first, as people read a hand. */
const sorted = (cards: string[]): string[] =>
  [...cards].sort((a, b) => RANKS.indexOf(b[0]) - RANKS.indexOf(a[0]) || SUITS.indexOf(a[1]) - SUITS.indexOf(b[1]));

/**
 * Check a hand sent by the calculator, and put it in a fixed order.
 *
 * The order is what makes `@@unique([sessionId, board, seats])` recognise the same
 * hand from two phones, or from a retry. Only the flop is sorted within the board:
 * swapping the turn and river would tell a different story.
 */
export function parseHandInput(body: unknown, nightPlayerIds: readonly string[]): HandInput {
  const { board, seats, allInStreet, pot } = (body ?? {}) as Record<string, unknown>;

  const boardCards = splitCards(board, 5, 'The board');

  if (!Array.isArray(seats) || seats.length < MIN_SEATS || seats.length > MAX_SEATS) {
    throw new ValidationError(`A hand needs ${MIN_SEATS} to ${MAX_SEATS} players`);
  }
  const parsed = seats.map((seat): HandSeat => {
    const { playerId, cards } = (seat ?? {}) as Record<string, unknown>;
    if (typeof playerId !== 'string' || !nightPlayerIds.includes(playerId)) {
      throw new ValidationError('Every player in the hand must be in this session');
    }
    return { playerId, cards: sorted(splitCards(cards, 2, 'Each player')).join('') };
  });
  if (new Set(parsed.map((s) => s.playerId)).size !== parsed.length) {
    throw new ValidationError('A player can only be in the hand once');
  }

  const all = [...boardCards, ...parsed.flatMap((s) => splitCards(s.cards, 2, 'Each player'))];
  if (new Set(all).size !== all.length) {
    throw new ValidationError('The same card is in the hand twice');
  }

  // Null is an answer ("no all-in"); missing means nobody was asked.
  if (allInStreet !== null && !ALL_IN_STREETS.includes(allInStreet as AllInStreet)) {
    throw new ValidationError('Say when the money went in');
  }

  const hasPot = pot !== undefined && pot !== null;
  if (hasPot && (typeof pot !== 'number' || !Number.isFinite(pot) || round(pot) <= 0)) {
    throw new ValidationError('The pot must be more than zero');
  }

  return {
    board: [...sorted(boardCards.slice(0, 3)), ...boardCards.slice(3)].join(''),
    seats: JSON.stringify(parsed.sort((a, b) => (a.playerId < b.playerId ? -1 : 1))),
    allInStreet: allInStreet as AllInStreet | null,
    pot: hasPot ? round(pot as number) : null,
  };
}
