/**
 * Pure rules for a season decided by points: each night pays points by place,
 * plus one for finishing above the season's leader.
 *
 * Nothing here is stored — the season is recounted from saved nights, so a
 * corrected night corrects every night after it. Money is compared in whole
 * cents and returned in currency units.
 *
 * Callers pass only completed, non-deleted nights of one season or pool.
 * Deactivated players are included: hiding them must not move anyone's points.
 */

/** Nights counted before the hunt starts, so that there is a real leader to hunt. */
export const HUNT_STARTS_AFTER = 10;

export interface PointsNightRow {
  sessionId: string;
  date: Date;
  createdAt: Date;
  entries: { playerId: string; playerName: string; buyIn: number; cashOut: number }[];
}

export interface PlayerNightPoints {
  playerId: string;
  placePoints: number;
  huntPoints: 0 | 1;
  points: number;
}

export interface NightPoints {
  sessionId: string;
  /** Who was hunted that night, only if they played it. */
  huntedId: string | null;
  players: PlayerNightPoints[];
  /** Player ids in table order after that night. */
  order: string[];
}

export interface PointsRow {
  playerId: string;
  playerName: string;
  points: number;
  huntPoints: number;
  nightsWon: number;
  balance: number;
  nights: number;
}

export interface SeasonPoints {
  nights: NightPoints[];
  table: PointsRow[];
  /** Who is hunted on the next night. */
  huntedId: string | null;
}

/** Points, then nights won, then money. Zero when level on all three. */
export function comparePoints(a: PointsRow, b: PointsRow): number {
  return b.points - a.points || b.nightsWon - a.nightsWon || b.balance - a.balance;
}

/** A night's players, best result first, each with their result in cents. */
function nightResults(night: PointsNightRow) {
  return night.entries
    .map(({ playerId, playerName, buyIn, cashOut }) => ({
      playerId,
      playerName,
      cents: Math.round((cashOut - buyIn) * 100),
    }))
    .sort((a, b) => b.cents - a.cents || a.playerName.localeCompare(b.playerName));
}

/**
 * First of N earns N points and last earns 1, for results already sorted best
 * first. Level results share the average of the places they occupy.
 */
function pointsByPlace(cents: number[]): number[] {
  return cents.map((result) => {
    const first = cents.indexOf(result);
    const last = cents.lastIndexOf(result);
    return cents.length - (first + last) / 2;
  });
}

/** Whoever is alone in first once enough nights are counted. */
function leaderToHunt(table: PointsRow[], nightsCounted: number): string | null {
  const [first, second] = table;
  if (nightsCounted < HUNT_STARTS_AFTER || !first) return null;
  return second && comparePoints(first, second) === 0 ? null : first.playerId;
}

/** Every night's points and the table they add up to. */
export function computeSeasonPoints(nights: PointsNightRow[]): SeasonPoints {
  const inOrder = [...nights].sort(
    (a, b) =>
      a.date.getTime() - b.date.getTime() ||
      a.createdAt.getTime() - b.createdAt.getTime() ||
      a.sessionId.localeCompare(b.sessionId)
  );
  const rows = new Map<string, PointsRow>();
  const counted: NightPoints[] = [];
  let table: PointsRow[] = [];

  for (const night of inOrder) {
    const results = nightResults(night);
    const places = pointsByPlace(results.map((r) => r.cents));
    // The leader is the one going into the night, so read the table before adding it.
    const leaderId = leaderToHunt(table, counted.length);
    const leader = results.find((r) => r.playerId === leaderId);

    const players = results.map((result, i): PlayerNightPoints => {
      const huntPoints = leader && result.cents > leader.cents ? 1 : 0;
      const points = places[i] + huntPoints;

      const row = rows.get(result.playerId) ?? {
        playerId: result.playerId,
        playerName: result.playerName,
        points: 0,
        huntPoints: 0,
        nightsWon: 0,
        balance: 0,
        nights: 0,
      };
      row.points += points;
      row.huntPoints += huntPoints;
      row.nightsWon += result.cents === results[0].cents ? 1 : 0;
      // Added in cents so that a season of small sums does not drift.
      row.balance = (Math.round(row.balance * 100) + result.cents) / 100;
      row.nights += 1;
      rows.set(result.playerId, row);

      return { playerId: result.playerId, placePoints: places[i], huntPoints, points };
    });

    table = [...rows.values()].sort(
      (a, b) => comparePoints(a, b) || a.playerName.localeCompare(b.playerName)
    );
    counted.push({
      sessionId: night.sessionId,
      huntedId: leader?.playerId ?? null,
      players,
      order: table.map((row) => row.playerId),
    });
  }

  return { nights: counted, table, huntedId: leaderToHunt(table, counted.length) };
}
