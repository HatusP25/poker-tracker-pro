/**
 * The year Wrapped is for right now, or null outside the holidays. December
 * looks back at the year ending, January at the one that just did.
 */
export function wrappedYear(now: Date): number | null {
  const month = now.getMonth();
  if (month === 11) return now.getFullYear();
  if (month === 0) return now.getFullYear() - 1;
  return null;
}
