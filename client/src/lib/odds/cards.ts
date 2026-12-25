/** 0..51: suit * 13 + rank, where rank 0 is the deuce and 12 the ace. */
export type Card = number;

export const RANKS = '23456789TJQKA';
export const SUITS = 'shdc';
export const DECK_SIZE = 52;

export const SUIT_SYMBOLS = ['♠', '♥', '♦', '♣'] as const;
const SUIT_NAMES = ['spades', 'hearts', 'diamonds', 'clubs'] as const;
export const RANK_NAMES = [
  'deuce', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'jack', 'queen', 'king', 'ace',
] as const;

export const rankOf = (card: Card): number => card % 13;
export const suitOf = (card: Card): number => Math.floor(card / 13);
export const makeCard = (rank: number, suit: number): Card => suit * 13 + rank;

/** What is printed on the card. Tens read "10", as they do on a real deck. */
export const rankLabel = (rank: number): string => (RANKS[rank] === 'T' ? '10' : RANKS[rank]);

export const cardLabel = (card: Card): string => rankLabel(rankOf(card)) + SUIT_SYMBOLS[suitOf(card)];

/** For screen readers: "ace of spades". */
export const cardName = (card: Card): string => `${RANK_NAMES[rankOf(card)]} of ${SUIT_NAMES[suitOf(card)]}`;

/** Parse `"As Kd"`. */
export const parseCards = (text: string): Card[] =>
  text
    .split(/\s+/)
    .filter(Boolean)
    .map((token) => {
      const rank = RANKS.indexOf(token[0]);
      const suit = SUITS.indexOf(token[1]);
      if (token.length !== 2 || rank < 0 || suit < 0) throw new Error(`Not a card: ${token}`);
      return makeCard(rank, suit);
    });
