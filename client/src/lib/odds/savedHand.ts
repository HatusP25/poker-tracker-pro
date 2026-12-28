import type { AllInStreet, SavedHand } from '@/types';
import { RANKS, SUITS, parseCards, rankOf, suitOf, type Card } from './cards';
import type { HoleCards, StreetOdds } from './equity';
import type { HandState, ReadyHand } from './handState';

/** A hand's cards as the server keeps them: "AsAh", and five for the board. */
export interface HandCards {
  board: string;
  seats: { playerId: string; cards: string }[];
}

const cardText = (card: Card): string => RANKS[rankOf(card)] + SUITS[suitOf(card)];
const toText = (cards: (Card | null)[]): string | null =>
  cards.some((c) => c === null) ? null : (cards as Card[]).map(cardText).join('');

export const cardsOf = (text: string): Card[] => parseCards(text.replace(/(..)/g, '$1 '));

/** What to send, or null until the river is in. */
export function toSavedCards(state: HandState): HandCards | null {
  const board = toText(state.board);
  const seats = state.seats.map((s) => ({ playerId: s.playerId, cards: toText(s.cards) }));
  if (state.seats.length < 2 || board === null || seats.some((s) => s.cards === null)) return null;
  return { board, seats: seats as HandCards['seats'] };
}

export const toReady = ({ board, seats }: HandCards): ReadyHand => ({
  hands: seats.map((s) => cardsOf(s.cards) as HoleCards),
  board: cardsOf(board),
});

/** Equal for the same hand in any seat or card order, like the server's unique index. */
export function savedKey({ board, seats }: HandCards): string {
  const inOrder = (text: string) => cardsOf(text).sort((a, b) => a - b).join('.');
  return [
    inOrder(board.slice(0, 6)),
    board.slice(6),
    ...seats.map((s) => `${s.playerId}:${inOrder(s.cards)}`).sort(),
  ].join('|');
}

export const handKey = (state: HandState): string | null => {
  const cards = toSavedCards(state);
  return cards && savedKey(cards);
};

/** The streets that still mattered once the money was in. */
export const fromAllIn = (streets: StreetOdds[], allIn: AllInStreet | null): StreetOdds[] =>
  allIn === null ? streets : streets.slice(streets.findIndex((s) => s.street === allIn));

/** Hands with no pot go last; equal ones stay in the order they came. */
export const biggestPotFirst = (hands: SavedHand[]): SavedHand[] =>
  [...hands].sort((a, b) => (b.pot ?? 0) - (a.pot ?? 0));

/** Past any real chance, so split pots come last. */
const SPLIT = 2;

/** The winner's chance when the money went in: the lower, the better the story. */
function longShot(streets: StreetOdds[], allIn: AllInStreet | null): number {
  const river = streets[streets.length - 1].players;
  const winners = river.flatMap((p, i) => (p.share > 0 ? [i] : []));
  return winners.length > 1 ? SPLIT : fromAllIn(streets, allIn)[0].players[winners[0]].share;
}

/**
 * The biggest pot; between equal pots, or with no pots at all, the longest shot
 * that came in; then the earliest.
 *
 * `odds` holds null for a hand that couldn't be counted. Returns null while the
 * answer still depends on hands that are missing from it.
 */
export function handOfTheNight(
  hands: SavedHand[],
  odds: ReadonlyMap<string, StreetOdds[] | null>
): string | null {
  const biggest = Math.max(...hands.map((h) => h.pot ?? 0));
  const rivals = hands
    .filter((h) => (h.pot ?? 0) === biggest)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  if (rivals.length < 2) return rivals[0]?.id ?? null;
  if (rivals.some((h) => !odds.has(h.id))) return null;

  const drama = (hand: SavedHand) => {
    const streets = odds.get(hand.id);
    return streets ? longShot(streets, hand.allInStreet) : Infinity;
  };
  return rivals.reduce((best, hand) => (drama(hand) < drama(best) ? hand : best)).id;
}
