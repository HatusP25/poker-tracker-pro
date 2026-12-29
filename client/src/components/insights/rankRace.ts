import type { SeasonPoints, Session } from '@/types';

/**
 * The Race for #1 — leaderboard position after every night.
 *
 * Pulled out of the chart component for two reasons. It was the page's only
 * client-side computation over raw sessions, and it counted **in-progress**
 * nights: a live table stores `cashOut = 0` for everyone still sitting, so the
 * moment a night started the whole field appeared to lose their buy-in and the
 * race jumped. The server-side endpoints already exclude those (D-006); this is
 * the client's copy of the same rule.
 *
 * It also has a second job now: the chart's headline. "Lucho has held #1 for
 * fourteen nights" is the sentence the picture is making, and a chart that can
 * say its own conclusion earns its place on a story page.
 */

/** `date` is the raw ISO string; the chart formats it. Other keys are `playerId -> rank`. */
export interface RankRaceRow {
  date: string;
  [playerId: string]: string | number | undefined;
}

export interface RankRacePlayer {
  id: string;
  name: string;
  /** 1 = leading the group right now. */
  finalRank: number;
}

export interface RankRaceLeader {
  playerId: string;
  playerName: string;
  /** Consecutive nights, counting back from the latest, finishing first. */
  nights: number;
  /** Every night they finished first, streak or not. */
  nightsAtTop: number;
}

export interface RankRace {
  rows: RankRaceRow[];
  /** Final standing order — the order a legend should read in. */
  players: RankRacePlayer[];
  leader: RankRaceLeader | null;
  nights: number;
}

const EMPTY: RankRace = { rows: [], players: [], leader: null, nights: 0 };

/**
 * D-006: a night counts once it is `COMPLETED`. Sessions predating the status
 * column, and any fixture that omits it, are treated as finished — the field is
 * optional in the client's `Session` type, and defaulting the other way would
 * blank the chart rather than protect it.
 */
const isCompleted = (session: Session): boolean =>
  (session.status ?? 'COMPLETED') === 'COMPLETED';

export function buildRankRace(sessions: readonly Session[]): RankRace {
  const ordered = sessions
    .filter((s) => isCompleted(s) && (s.entries?.length ?? 0) > 0)
    // A copy: `sessions` is the TanStack Query cache array and sorting it in
    // place would mutate every other consumer's data.
    .slice()
    .sort(
      (a, b) =>
        new Date(a.date).getTime() - new Date(b.date).getTime() || a.id.localeCompare(b.id)
    );

  if (ordered.length === 0) return EMPTY;

  const cumulative = new Map<string, number>();
  const names = new Map<string, string>();
  const nights: RacedNight[] = [];

  for (const session of ordered) {
    for (const entry of session.entries ?? []) {
      names.set(entry.playerId, entry.player?.name ?? entry.playerId);
      cumulative.set(
        entry.playerId,
        (cumulative.get(entry.playerId) ?? 0) + (entry.cashOut - entry.buyIn)
      );
    }

    nights.push({ date: session.date, order: standingOrder(cumulative, names) });
  }

  return raceOf(nights, names);
}

/**
 * The race of a points season: the table order the server sent after each night.
 * It includes deactivated players, who are left out here as on the standings.
 */
export function buildPointsRace(
  sessions: readonly Session[],
  { nights, table }: Pick<SeasonPoints, 'nights' | 'table'>
): RankRace {
  const names = new Map(
    table.filter((row) => row.isActive).map((row) => [row.playerId, row.playerName])
  );
  const dates = new Map(sessions.map((session) => [session.id, session.date]));

  return raceOf(
    nights
      // The two lists are fetched apart, so a night can be missing for a moment.
      .filter((night) => dates.has(night.sessionId))
      .map((night) => ({
        date: dates.get(night.sessionId)!,
        order: night.order.filter((playerId) => names.has(playerId)),
      })),
    names
  );
}

/** A night and the players in table order once it was counted. */
interface RacedNight {
  date: string;
  order: string[];
}

function raceOf(nights: readonly RacedNight[], names: ReadonlyMap<string, string>): RankRace {
  if (nights.length === 0) return EMPTY;

  const rows = nights.map(({ date, order }) => {
    const row: RankRaceRow = { date };
    order.forEach((playerId, index) => {
      row[playerId] = index + 1;
    });
    return row;
  });
  const players: RankRacePlayer[] = nights[nights.length - 1].order.map((id, index) => ({
    id,
    name: names.get(id) ?? id,
    finalRank: index + 1,
  }));

  return { rows, players, leader: leadStreak(rows, names), nights: rows.length };
}

/** Most profit first; ties resolved by name, so the same history draws the same chart. */
function standingOrder(
  cumulative: ReadonlyMap<string, number>,
  names: ReadonlyMap<string, string>
): string[] {
  return [...cumulative.entries()]
    .sort(
      (a, b) =>
        b[1] - a[1] || (names.get(a[0]) ?? a[0]).localeCompare(names.get(b[0]) ?? b[0])
    )
    .map(([playerId]) => playerId);
}

/** How long the current leader has been the leader. */
function leadStreak(
  rows: readonly RankRaceRow[],
  names: ReadonlyMap<string, string>
): RankRaceLeader | null {
  const leaderOf = (row: RankRaceRow): string | null =>
    Object.keys(row).find((key) => key !== 'date' && row[key] === 1) ?? null;

  const current = rows.length > 0 ? leaderOf(rows[rows.length - 1]) : null;
  if (!current) return null;

  let nights = 0;
  for (let i = rows.length - 1; i >= 0 && leaderOf(rows[i]) === current; i--) {
    nights++;
  }
  const nightsAtTop = rows.filter((row) => leaderOf(row) === current).length;

  return { playerId: current, playerName: names.get(current) ?? current, nights, nightsAtTop };
}

export interface FocusedRankRace extends RankRace {
  /** Players in the race but not drawn. */
  hiddenCount: number;
  /**
   * The "outside the top N" row (N + 1), or null when everyone fits. A
   * contender's line rests here on nights they were further down, so the axis
   * stays N + 1 rows tall however big the group grows.
   */
  floorRank: number | null;
}

/** Key holding a player's true rank on a row, for the tooltip, when the plotted value is clamped. */
export const trueRankKey = (playerId: string): string => `rank:${playerId}`;

/** Key for the faint series a contender rides while outside the top N. */
export const floorKey = (playerId: string): string => `floor:${playerId}`;

/**
 * The race, cut to the current top `limit`.
 *
 * A line per regular stopped working once groups passed six or seven players:
 * the crossings the chart exists to show disappeared into the tangle, and the
 * axis grew to #12. The question the chart answers is who is fighting for #1,
 * and that is the current top five. Their whole history is kept: on nights a
 * contender was outside the top five, the plotted value is the floor row and
 * the true rank is kept under `trueRankKey` so the hover can still say "#8".
 *
 * Floor nights are split off the main series: several contenders parked on
 * one row draw over each other, and only whichever is painted last shows. The
 * main key (`player.id`) holds the floor value only next to a top-N night, so
 * the drop-out and climb-back slopes still draw; `floorKey` holds every floor
 * night, for a faint "waiting below" line.
 */
export function focusRankRace(race: RankRace, limit: number): FocusedRankRace {
  if (race.players.length <= limit) {
    return { ...race, hiddenCount: 0, floorRank: null };
  }

  const players = race.players.slice(0, limit);
  const floorRank = limit + 1;

  const rankAt = (i: number, id: string): number | undefined => {
    const rank = race.rows[i]?.[id];
    return typeof rank === 'number' ? rank : undefined;
  };
  const inTop = (i: number, id: string): boolean => {
    const rank = rankAt(i, id);
    return rank !== undefined && rank < floorRank;
  };

  const rows = race.rows.map((row, i) => {
    const focused: RankRaceRow = { date: row.date };
    for (const player of players) {
      const rank = rankAt(i, player.id);
      if (rank === undefined) continue;
      focused[trueRankKey(player.id)] = rank;
      if (rank < floorRank) {
        focused[player.id] = rank;
        continue;
      }
      focused[floorKey(player.id)] = floorRank;
      if (inTop(i - 1, player.id) || inTop(i + 1, player.id)) {
        focused[player.id] = floorRank;
      }
    }
    return focused;
  });

  return {
    ...race,
    rows,
    players,
    hiddenCount: race.players.length - limit,
    floorRank,
  };
}

/**
 * The sentence the chart is making. A short current streak undersells a player
 * who has been on top most of the history, so a returning leader is credited
 * with all their nights at #1.
 */
export function raceHeadline(leader: RankRaceLeader | null, nights: number): string {
  if (!leader) return 'The race so far';
  if (leader.nightsAtTop > leader.nights) {
    return `${leader.playerName} is back on top · #1 on ${leader.nightsAtTop} of ${nights} nights`;
  }
  if (leader.nights > 1) return `${leader.playerName} has held #1 for ${leader.nights} nights`;
  return `${leader.playerName} just took #1`;
}
