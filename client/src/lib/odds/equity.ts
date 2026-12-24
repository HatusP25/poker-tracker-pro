import { DECK_SIZE, rankOf, suitOf, type Card } from './cards';
import { describeHand, evaluate, evaluateCards, suitMasks } from './evaluator';

export type HoleCards = [Card, Card];
export type Street = 'preflop' | 'flop' | 'turn' | 'river';

export interface PlayerOdds {
  /** Fraction of boards this player wins outright. */
  win: number;
  /** Fraction of boards this player splits. */
  tie: number;
  /** Expected share of the pot: a win counts 1, an n-way split 1/n. */
  share: number;
  /** What they hold right now, in words. */
  hand: string;
  /** Next cards that would put them alone in front. Flop and turn only. */
  outs: Card[];
}

export interface StreetOdds {
  street: Street;
  /** How many runouts were counted. */
  boards: number;
  players: PlayerOdds[];
}

const STREET_BY_BOARD: Record<number, Street> = { 0: 'preflop', 3: 'flop', 4: 'turn', 5: 'river' };

/** Indices of whoever holds the best hand on this board. */
const leaders = (hands: readonly HoleCards[], board: readonly Card[]): number[] => {
  const scores = hands.map((hand) => evaluateCards([...hand, ...board]));
  const best = Math.max(...scores);
  return scores.flatMap((s, i) => (s === best ? [i] : []));
};

/**
 * Exact odds for a set of face-up hands: every remaining board is dealt and
 * counted, never sampled. Before the flop that is up to 1.7 million boards, so
 * run it in the worker (see `useHandOdds`).
 */
export function streetOdds(hands: readonly HoleCards[], board: readonly Card[]): StreetOdds {
  const street = STREET_BY_BOARD[board.length];
  if (!street) throw new Error(`Not a complete street: ${board.length} board cards`);

  const n = hands.length;
  const used = new Set([...hands.flat(), ...board]);
  const deck: Card[] = [];
  for (let card = 0; card < DECK_SIZE; card++) if (!used.has(card)) deck.push(card);
  const deckSize = deck.length;
  const suits = deck.map(suitOf);
  const bits = deck.map((card) => 1 << rankOf(card));

  const holes = hands.map(suitMasks);
  const wins = new Array<number>(n).fill(0);
  const ties = new Array<number>(n).fill(0);
  const shares = new Array<number>(n).fill(0);
  const scores = new Array<number>(n).fill(0);
  let boards = 0;

  const showdown = (b0: number, b1: number, b2: number, b3: number) => {
    let best = -1;
    let holders = 0;
    for (let i = 0; i < n; i++) {
      const hole = holes[i];
      const value = evaluate(hole[0] | b0, hole[1] | b1, hole[2] | b2, hole[3] | b3);
      scores[i] = value;
      if (value > best) {
        best = value;
        holders = 1;
      } else if (value === best) holders++;
    }
    for (let i = 0; i < n; i++) {
      if (scores[i] !== best) continue;
      if (holders === 1) wins[i]++;
      else {
        ties[i]++;
        shares[i] += 1 / holders;
      }
    }
    boards++;
  };

  const deal = (from: number, left: number, b0: number, b1: number, b2: number, b3: number) => {
    if (left === 0) {
      showdown(b0, b1, b2, b3);
      return;
    }
    for (let i = from; i <= deckSize - left; i++) {
      const suit = suits[i];
      const bit = bits[i];
      deal(
        i + 1,
        left - 1,
        suit === 0 ? b0 | bit : b0,
        suit === 1 ? b1 | bit : b1,
        suit === 2 ? b2 | bit : b2,
        suit === 3 ? b3 | bit : b3
      );
    }
  };
  deal(0, 5 - board.length, ...suitMasks(board));

  const outs: Card[][] = hands.map(() => []);
  if (street === 'flop' || street === 'turn') {
    const now = leaders(hands, board);
    const aheadAlone = now.length === 1 ? now[0] : -1;
    for (const card of deck) {
      const next = leaders(hands, [...board, card]);
      if (next.length === 1 && next[0] !== aheadAlone) outs[next[0]].push(card);
    }
  }

  return {
    street,
    boards,
    players: hands.map((hand, i) => ({
      win: wins[i] / boards,
      tie: ties[i] / boards,
      share: (wins[i] + shares[i]) / boards,
      hand: describeHand([...hand, ...board]),
      outs: outs[i],
    })),
  };
}

/** Odds at every street dealt so far, pre-flop first. `oddsFor` lets the worker add a cache. */
export function allStreets(
  hands: readonly HoleCards[],
  board: readonly Card[],
  oddsFor: typeof streetOdds = streetOdds
): StreetOdds[] {
  return [0, 3, 4, 5]
    .filter((dealt) => dealt <= board.length)
    .map((dealt) => oddsFor(hands, board.slice(0, dealt)));
}
