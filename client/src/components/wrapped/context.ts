import { createContext, useContext } from 'react';
import type { ChipStage } from './stage/ChipStage';
import type { Slide } from '@/lib/wrapped/slides';
import type { Money } from '@/lib/wrapped/copy';
import type { WrappedPlayer, WrappedResponse } from '@/types';

/** What every slide can reach: the facts, how to show them, and the remote control. */
export interface ShowValue {
  data: WrappedResponse;
  /** Whose personal show this is, if it is one. */
  me: WrappedPlayer | null;
  money: Money;
  color: (playerId: string) => string;
  player: (playerId: string) => WrappedPlayer;
  /** Links to another show in the same period. */
  hrefFor: (playerId?: string) => string;
  next: () => void;
  /** The chips, for a slide that needs to move them itself. Null without 3D. */
  stage: () => ChipStage | null;
  seatsUrl: string;
  replay: () => void;
  still: boolean;
}

const ShowContext = createContext<ShowValue | null>(null);
export const ShowProvider = ShowContext.Provider;

export const useShow = (): ShowValue => {
  const value = useContext(ShowContext);
  if (!value) throw new Error('useShow must be used inside a Wrapped show');
  return value;
};

export interface SlideProps {
  slide: Slide;
}
