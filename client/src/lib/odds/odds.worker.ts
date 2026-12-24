import { allStreets, streetOdds, type StreetOdds } from './equity';
import type { ReadyHand } from './handState';

export interface OddsRequest extends ReadyHand {
  key: string;
}

export interface OddsResponse {
  key: string;
  streets: StreetOdds[];
}

/** Pre-flop is nearly all the work and never changes as the board is dealt. */
let preflop: { key: string; odds: StreetOdds } | null = null;

const withPreflopCache: typeof streetOdds = (hands, board) => {
  if (board.length > 0) return streetOdds(hands, board);
  const key = hands.join('|');
  if (preflop?.key !== key) preflop = { key, odds: streetOdds(hands, board) };
  return preflop.odds;
};

self.onmessage = ({ data }: MessageEvent<OddsRequest>) => {
  const response: OddsResponse = { key: data.key, streets: allStreets(data.hands, data.board, withPreflopCache) };
  self.postMessage(response);
};
