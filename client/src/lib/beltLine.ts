import type { BeltLineage } from '@/types';

export interface BeltLineInput {
  sessionDate: string;
  sessionPlayerIds: string[]; // ids of players who played in this session
  belt: BeltLineage | null | undefined;
}

const ordinal = (n: number): string => {
  const v = n % 100;
  if (v >= 11 && v <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
};

const sameDay = (a: string, b: string) => a.slice(0, 10) === b.slice(0, 10);

/**
 * Derives the "Belt" line for the copy-for-WhatsApp message and any belt
 * chip on a session page, by comparing the current reign to this session:
 * - Reign started on this session's date → the belt changed hands tonight.
 * - Otherwise, if the current holder played tonight → they defended it.
 * - Otherwise (holder absent, no title change) → the belt wasn't in play.
 */
export function deriveBeltLine({ sessionDate, sessionPlayerIds, belt }: BeltLineInput): string | undefined {
  if (!belt?.current) return undefined;
  const { current } = belt;

  if (sameDay(current.fromDate, sessionDate)) {
    if (current.wonByForfeit) {
      return `${current.playerName} claims The Belt after ${current.takenFromPlayerName} missed three nights in a row`;
    }
    return current.takenFromPlayerName
      ? `${current.playerName} takes The Belt from ${current.takenFromPlayerName}`
      : `${current.playerName} becomes the first champion`;
  }

  if (sessionPlayerIds.includes(current.playerId)) {
    return `${current.playerName} defends (${ordinal(current.defenses)} defense)`;
  }

  return undefined;
}

/** What it would take for the belt to move next, given how many nights the holder has missed. */
export function beltStakes(holderName: string, missedInARow: number): string {
  if (missedInARow === 0) {
    return `The belt is at stake every time ${holderName} plays. Three missed nights in a row and it goes to that night's biggest winner.`;
  }
  if (missedInARow === 1) {
    return `${holderName} missed the last night. Miss the next two as well and the belt goes to that night's biggest winner.`;
  }
  return `${holderName} missed the last ${missedInARow} nights. Miss the next one too and the belt goes to that night's biggest winner.`;
}
