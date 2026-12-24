import { useEffect, useRef, useState } from 'react';
import type { StreetOdds } from '@/lib/odds/equity';
import type { ReadyHand } from '@/lib/odds/handState';
import type { OddsRequest, OddsResponse } from '@/lib/odds/odds.worker';

/**
 * Odds for a face-up hand, counted in a Web Worker so the page never freezes.
 *
 * An answer is only returned while it belongs to the hand on screen: after a
 * card changes, `streets` is null until that exact hand has been counted.
 */
export function useHandOdds(hand: ReadyHand | null): { streets: StreetOdds[] | null; failed: boolean } {
  const key = hand && JSON.stringify(hand);
  const worker = useRef<Worker | null>(null);
  const latestKey = useRef<string | null>(null);
  const [answer, setAnswer] = useState<OddsResponse | null>(null);
  const [failedKey, setFailedKey] = useState<string | null>(null);

  useEffect(
    () => () => {
      worker.current?.terminate();
      worker.current = null;
    },
    []
  );

  useEffect(() => {
    latestKey.current = key;
    if (!key) return;
    setFailedKey(null);
    if (!worker.current) {
      worker.current = new Worker(new URL('../lib/odds/odds.worker.ts', import.meta.url), { type: 'module' });
      worker.current.onmessage = ({ data }: MessageEvent<OddsResponse>) => {
        // Quick edits queue up; only the hand on screen matters.
        if (data.key === latestKey.current) setAnswer(data);
      };
    }
    worker.current.onerror = () => {
      // A worker that failed to load never answers, so the next card gets a new one.
      worker.current?.terminate();
      worker.current = null;
      setFailedKey(key);
    };
    const request: OddsRequest = { key, ...(JSON.parse(key) as ReadyHand) };
    worker.current.postMessage(request);
  }, [key]);

  return {
    streets: key !== null && answer?.key === key ? answer.streets : null,
    failed: key !== null && failedKey === key,
  };
}
