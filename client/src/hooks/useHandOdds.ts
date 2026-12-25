import { useCallback, useEffect, useState } from 'react';
import type { StreetOdds } from '@/lib/odds/equity';
import type { ReadyHand } from '@/lib/odds/handState';
import type { OddsResponse } from '@/lib/odds/odds.worker';
import { OddsRunner } from '@/lib/odds/oddsRunner';

interface HandOdds {
  /** Null until the hand on screen, and no other, has been counted. */
  streets: StreetOdds[] | null;
  failed: boolean;
  retry: () => void;
}

/** Odds for a face-up hand, counted in a Web Worker so the page never freezes. */
export function useHandOdds(hand: ReadyHand | null): HandOdds {
  const key = hand && JSON.stringify(hand);
  const [answer, setAnswer] = useState<OddsResponse | null>(null);
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const [runner] = useState(
    () =>
      new OddsRunner(
        () => new Worker(new URL('../lib/odds/odds.worker.ts', import.meta.url), { type: 'module' }),
        setAnswer,
        setFailedKey
      )
  );

  useEffect(() => () => runner.dispose(), [runner]);

  const count = useCallback(() => {
    setFailedKey(null);
    runner.request(key ? { key, ...(JSON.parse(key) as ReadyHand) } : null);
  }, [key, runner]);

  useEffect(count, [count]);

  return {
    streets: key !== null && answer?.key === key ? answer.streets : null,
    failed: key !== null && failedKey === key,
    retry: count,
  };
}
