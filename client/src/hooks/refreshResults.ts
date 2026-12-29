import type { QueryClient } from '@tanstack/react-query';

/**
 * Everything counted from the nights, by key prefix: the night list and the
 * prize pools (`sessions`), ranks, points and night summaries (`stats`), the
 * recap, records and Wrapped (`insights`), and the player story lines (`angles`).
 */
const COUNTED_FROM_NIGHTS = ['sessions', 'stats', 'insights', 'angles'] as const;

/**
 * Call when a night is finished, reopened, corrected, deleted or restored, or a
 * player joins or leaves the active roster. Every page is refreshed together, so
 * two of them cannot name different champions.
 */
export const refreshResults = (queryClient: QueryClient) =>
  Promise.all(
    COUNTED_FROM_NIGHTS.map((key) => queryClient.invalidateQueries({ queryKey: [key] }))
  );
