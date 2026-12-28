import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useHandOdds } from '@/hooks/useHandOdds';
import { handsApi } from '@/lib/api';
import type { StreetOdds } from '@/lib/odds/equity';
import { toReady } from '@/lib/odds/savedHand';
import type { SavedHand } from '@/types';

const LIVE_REFRESH_MS = 30_000;
const handsKey = (sessionId: string) => ['saved-hands', sessionId];

/** The night's hands. While it is live, other phones may be saving too. */
export const useSavedHands = (sessionId: string, live = false) =>
  useQuery({
    queryKey: handsKey(sessionId),
    queryFn: async () => (await handsApi.list(sessionId)).data,
    enabled: !!sessionId,
    staleTime: 0,
    refetchInterval: live ? LIVE_REFRESH_MS : false,
  });

export const useSaveHand = (sessionId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (hand: Parameters<typeof handsApi.save>[1]) => handsApi.save(sessionId, hand),
    onSuccess: ({ data, status }) => {
      // Straight into the list, so the form can't offer the same hand again.
      queryClient.setQueryData<SavedHand[]>(handsKey(sessionId), (hands = []) => [
        data,
        ...hands.filter((h) => h.id !== data.id),
      ]);
      queryClient.invalidateQueries({ queryKey: handsKey(sessionId) });
      toast.success(status === 201 ? 'Hand saved' : 'That hand was already saved');
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.message || 'Couldn’t save the hand. Try again.');
    },
  });
};

export const useDeleteHand = (sessionId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (handId: string) => handsApi.delete(sessionId, handId),
    onSuccess: () => toast.success('Hand deleted'),
    onError: (error: any) => {
      toast.error(error.response?.data?.message || 'Couldn’t delete the hand. Try again.');
    },
    // Also after an error: somebody else may have deleted it first.
    onSettled: () => queryClient.invalidateQueries({ queryKey: handsKey(sessionId) }),
  });
};

/** Odds for each hand by id, counted one at a time. Null for a hand that couldn't be. */
export function useSavedHandOdds(hands: SavedHand[]): ReadonlyMap<string, StreetOdds[] | null> {
  const [counted, setCounted] = useState<ReadonlyMap<string, StreetOdds[] | null>>(new Map());
  const next = hands.find((h) => !counted.has(h.id));
  const nextId = next?.id;
  const { streets, failed } = useHandOdds(useMemo(() => (next ? toReady(next) : null), [next]));

  useEffect(() => {
    if (nextId && (streets || failed)) setCounted((done) => new Map(done).set(nextId, streets));
  }, [nextId, streets, failed]);

  return counted;
}
