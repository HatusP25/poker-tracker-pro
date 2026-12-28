import { useMemo, useReducer, type Dispatch } from 'react';
import { useHandOdds } from '@/hooks/useHandOdds';
import type { StreetOdds } from '@/lib/odds/equity';
import { emptyHand, handReducer, readyHand, type HandAction, type HandState } from '@/lib/odds/handState';
import { verdict } from '@/lib/odds/verdict';

export const BOARD_LABELS = ['Flop 1', 'Flop 2', 'Flop 3', 'Turn', 'River'];

export interface HandPlayer {
  id: string;
  name: string;
}

export interface Hand {
  state: HandState;
  dispatch: Dispatch<HandAction>;
  /** In seat order. */
  names: string[];
  /** Null until every hand is in and counted. */
  streets: StreetOdds[] | null;
  calculating: boolean;
  failed: boolean;
  retry: () => void;
}

/**
 * One hand: its cards and its odds. Held by whichever screen shows it, so the
 * hand outlives a closed panel. Only SaveHand, on a live night, keeps it (D-017).
 *
 * `players` is only used to look names up; who can be picked is up to HandTable.
 */
export function useHand(players: HandPlayer[]): Hand {
  const [state, dispatch] = useReducer(handReducer, emptyHand);
  const ready = useMemo(() => readyHand(state), [state]);
  const { streets, failed, retry } = useHandOdds(ready);

  return {
    state,
    dispatch,
    names: state.seats.map((s) => players.find((p) => p.id === s.playerId)?.name ?? 'Player'),
    streets,
    calculating: ready !== null && !streets && !failed,
    failed,
    retry,
  };
}

/** The line on top: what to do next, or how the hand is going. */
export const headlineOf = ({ state, names, streets, calculating, failed }: Hand): string => {
  if (failed) return 'Couldn’t work out the odds.';
  if (streets) return verdict(streets, names);
  if (calculating) return 'Doing the math…';
  return state.seats.length < 2 ? 'Tap who’s in the hand.' : 'Enter everyone’s cards.';
};

/** Cards past an unfinished street are on the table but not in the odds yet. Say so. */
export const boardHintOf = ({ state }: Hand): string | null => {
  const ready = readyHand(state);
  if (!ready || state.board.filter((c) => c !== null).length === ready.board.length) return null;
  return ready.board.length === 0 ? 'Pre-flop odds until the whole flop is in.' : 'Flop odds until the turn is in.';
};
