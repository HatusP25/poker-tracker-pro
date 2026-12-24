import { RANK_NAMES, rankOf, suitOf, type Card } from './cards';

/**
 * Hand strength from four 13-bit masks, one per suit.
 *
 * Pre-flop heads-up means 1.7 million boards and two evaluations each, on a
 * phone, so this allocates nothing and leans on small lookup tables. A score is
 *
 *   category (4 bits) | ranks that make the hand (13 bits) | kickers (13 bits)
 *
 * Two masks with the same number of bits compare as integers exactly the way
 * their ranks compare from the top down, so scores compare with `>` and `===`.
 */

const CATEGORY_SHIFT = 26;
const MADE_SHIFT = 13;
const RANK_MASK = 0x1fff;

const HIGH_CARD = 0;
const PAIR = 1;
const TWO_PAIR = 2;
const TRIPS = 3;
const STRAIGHT = 4;
const FLUSH = 5;
const FULL_HOUSE = 6;
const QUADS = 7;
const STRAIGHT_FLUSH = 8;

const SIZE = 1 << 13;
const TOP1 = new Uint16Array(SIZE);
const TOP2 = new Uint16Array(SIZE);
const TOP3 = new Uint16Array(SIZE);
const TOP5 = new Uint16Array(SIZE);
const BITS = new Uint8Array(SIZE);
/** The top card of the best straight, as a one-bit mask; 0 when there is none. */
const STRAIGHT_TOP = new Uint16Array(SIZE);

const WHEEL = 0b1000000001111;

for (let mask = 1; mask < SIZE; mask++) {
  let kept = 0;
  let count = 0;
  for (let rank = 12; rank >= 0; rank--) {
    if (!(mask & (1 << rank))) continue;
    count++;
    if (count <= 5) kept |= 1 << rank;
    if (count <= 1) TOP1[mask] = kept;
    if (count <= 2) TOP2[mask] = kept;
    if (count <= 3) TOP3[mask] = kept;
  }
  TOP5[mask] = kept;
  BITS[mask] = count;

  if ((mask & WHEEL) === WHEEL) STRAIGHT_TOP[mask] = 1 << 3;
  for (let top = 4; top <= 12; top++) {
    const run = 0b11111 << (top - 4);
    if ((mask & run) === run) STRAIGHT_TOP[mask] = 1 << top;
  }
}

const score = (category: number, made: number, kickers: number): number =>
  (category << CATEGORY_SHIFT) | (made << MADE_SHIFT) | kickers;

/** Best five-card hand among the cards in the four suit masks. Higher wins. */
export function evaluate(s0: number, s1: number, s2: number, s3: number): number {
  const any = s0 | s1 | s2 | s3;

  // With seven cards or fewer, at most one suit can hold five.
  const flush = BITS[s0] >= 5 ? s0 : BITS[s1] >= 5 ? s1 : BITS[s2] >= 5 ? s2 : BITS[s3] >= 5 ? s3 : 0;
  if (flush && STRAIGHT_TOP[flush]) return score(STRAIGHT_FLUSH, STRAIGHT_TOP[flush], 0);

  const quads = s0 & s1 & s2 & s3;
  if (quads) return score(QUADS, quads, TOP1[any & ~quads]);

  const trips = ((s0 & s1) | (s2 & s3)) & ((s0 & s2) | (s1 & s3));
  // Held an even number of times. Quads are gone, so exactly twice.
  const pairs = any & ~(s0 ^ s1 ^ s2 ^ s3);

  if (trips) {
    const best = TOP1[trips];
    const full = (trips & ~best) | pairs;
    if (full) return score(FULL_HOUSE, best, TOP1[full]);
  }
  if (flush) return score(FLUSH, 0, TOP5[flush]);
  if (STRAIGHT_TOP[any]) return score(STRAIGHT, STRAIGHT_TOP[any], 0);
  if (trips) return score(TRIPS, trips, TOP2[any & ~trips]);
  if (pairs) {
    const best = TOP2[pairs];
    // One pair or two: TOP2 of a single bit is that bit.
    return BITS[best] === 2
      ? score(TWO_PAIR, best, TOP1[any & ~best])
      : score(PAIR, best, TOP3[any & ~best]);
  }
  return score(HIGH_CARD, 0, TOP5[any]);
}

export type SuitMasks = [number, number, number, number];

export function suitMasks(cards: readonly Card[]): SuitMasks {
  const masks: SuitMasks = [0, 0, 0, 0];
  for (const card of cards) masks[suitOf(card)] |= 1 << rankOf(card);
  return masks;
}

export const evaluateCards = (cards: readonly Card[]): number => evaluate(...suitMasks(cards));

const plural = (rank: number): string => {
  const name = RANK_NAMES[rank];
  return name === 'six' ? 'sixes' : `${name}s`;
};
const capitalise = (text: string): string => text[0].toUpperCase() + text.slice(1);
const topRank = (mask: number): number => 31 - Math.clz32(mask);

const describeHoleCards = (a: Card, b: Card): string => {
  const high = Math.max(rankOf(a), rankOf(b));
  const low = Math.min(rankOf(a), rankOf(b));
  if (high === low) return `Pocket ${plural(high)}`;
  return `${capitalise(RANK_NAMES[high])}-${RANK_NAMES[low]} ${suitOf(a) === suitOf(b) ? 'suited' : 'offsuit'}`;
};

/** "Two pair, aces and kings". Two cards are named as hole cards. */
export function describeHand(cards: readonly Card[]): string {
  if (cards.length === 2) return describeHoleCards(cards[0], cards[1]);

  const value = evaluateCards(cards);
  const made = (value >>> MADE_SHIFT) & RANK_MASK;
  const kickers = value & RANK_MASK;

  switch (value >>> CATEGORY_SHIFT) {
    case STRAIGHT_FLUSH:
      return topRank(made) === 12 ? 'Royal flush' : `Straight flush to the ${RANK_NAMES[topRank(made)]}`;
    case QUADS:
      return `Four ${plural(topRank(made))}`;
    case FULL_HOUSE:
      return `Full house, ${plural(topRank(made))} over ${plural(topRank(kickers))}`;
    case FLUSH:
      return `Flush, ${RANK_NAMES[topRank(kickers)]} high`;
    case STRAIGHT:
      return `Straight to the ${RANK_NAMES[topRank(made)]}`;
    case TRIPS:
      return `Three ${plural(topRank(made))}`;
    case TWO_PAIR: {
      const high = topRank(made);
      return `Two pair, ${plural(high)} and ${plural(topRank(made & ~(1 << high)))}`;
    }
    case PAIR:
      return `Pair of ${plural(topRank(made))}`;
    default:
      return `${capitalise(RANK_NAMES[topRank(kickers)])} high`;
  }
}
