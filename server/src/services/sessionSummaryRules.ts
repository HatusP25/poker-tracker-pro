import { round } from '../utils/calculations';
import type { NightPoints } from './seasonPointsRules';

/**
 * Pure computations behind the post-session summary.
 *
 * These were previously interleaved with Prisma calls inside
 * `sessionSummaryService`, which made them untestable without a database and cost
 * one full-history query *per player* — plus a complete ranking recomputation per
 * player inside that loop. Following the `insightsService` convention, the service
 * now fetches the group's sessions once and these functions work over plain rows.
 */

export interface SummaryEntryRow {
  playerId: string;
  playerName: string;
  buyIn: number;
  cashOut: number;
}

export interface SummarySessionRow {
  id: string;
  /** ISO string. */
  date: string;
  /** Tie-breaker for sessions sharing a date. */
  createdAt: string;
  entries: SummaryEntryRow[];
}

export interface RankingChange {
  playerId: string;
  playerName: string;
  oldRank: number;
  newRank: number;
  change: number;
  profit: number;
}

export interface SessionHighlights {
  biggestWinner: { playerId: string; name: string; profit: number };
  biggestLoser: { playerId: string; name: string; profit: number };
  mostRebuys?: { playerId: string; name: string; rebuys: number };
  biggestComeback?: { playerId: string; name: string; description: string };
}

export interface StreakUpdate {
  playerId: string;
  playerName: string;
  type: 'win' | 'loss';
  count: number;
  isNew: boolean;
}

export interface Milestone {
  playerId: string;
  playerName: string;
  type: 'best_session' | 'total_games' | 'total_profit' | 'top_3';
  description: string;
  value?: number;
}

const profitOf = (e: SummaryEntryRow) => e.cashOut - e.buyIn;

/** Chronological order, with createdAt breaking ties so results are deterministic. */
const chronological = (sessions: SummarySessionRow[]): SummarySessionRow[] =>
  [...sessions].sort(
    (a, b) =>
      new Date(a.date).getTime() - new Date(b.date).getTime() ||
      new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  );

/**
 * Nights needed to hold a rank. Mirrors `qualifyingThreshold` in
 * `client/src/components/standings/standingsRules.ts` — change both together.
 */
export function qualifyingThreshold(sessionCount: number): number {
  if (!Number.isFinite(sessionCount) || sessionCount < 5) return 1;
  return Math.min(5, Math.max(1, Math.round(sessionCount * 0.2)));
}

/**
 * Leaderboard position per player across the given sessions, matching the
 * standings board: players under the nights floor are left out, and the rest are
 * ranked by total balance, then by name.
 *
 * `nightCount` is how many nights the group played in this window. It can exceed
 * `sessions.length`, because nights only deactivated players attended are
 * dropped from the rows but still count towards the floor.
 */
export function computeRankings(
  sessions: SummarySessionRow[],
  nightCount: number = sessions.length
): Map<string, number> {
  const totals = new Map<string, { name: string; balance: number; games: number }>();

  for (const session of sessions) {
    for (const entry of session.entries) {
      const t = totals.get(entry.playerId) ?? { name: entry.playerName, balance: 0, games: 0 };
      t.balance += profitOf(entry);
      t.games += 1;
      totals.set(entry.playerId, t);
    }
  }

  const minGames = qualifyingThreshold(nightCount);
  const ranked = [...totals.entries()]
    .filter(([, t]) => t.games >= minGames)
    .sort(
      (a, b) => round(b[1].balance) - round(a[1].balance) || a[1].name.localeCompare(b[1].name)
    );

  return new Map(ranked.map(([playerId], i) => [playerId, i + 1]));
}

/**
 * The same board for a season decided by points: the table's order after the last
 * of `nights`, without inactive players or those under the nights floor.
 */
export function computePointsRankings(
  nights: NightPoints[],
  activeIds: ReadonlySet<string>
): Map<string, number> {
  const played = new Map<string, number>();
  for (const { players } of nights) {
    for (const { playerId } of players) played.set(playerId, (played.get(playerId) ?? 0) + 1);
  }

  const minGames = qualifyingThreshold(nights.length);
  const order = nights.length ? nights[nights.length - 1].order : [];
  const ranked = order.filter((id) => activeIds.has(id) && (played.get(id) ?? 0) >= minGames);

  return new Map(ranked.map((playerId, i) => [playerId, i + 1]));
}

/** Sessions strictly before (`exclusive`) or up to and including a cutoff date. */
export function sessionsUpTo(
  sessions: SummarySessionRow[],
  cutoff: string,
  exclusive: boolean
): SummarySessionRow[] {
  const at = new Date(cutoff).getTime();
  return sessions.filter((s) => {
    const t = new Date(s.date).getTime();
    return exclusive ? t < at : t <= at;
  });
}

export function computeRankingChanges(
  entries: SummaryEntryRow[],
  before: Map<string, number>,
  after: Map<string, number>
): RankingChange[] {
  const changes = entries.map((entry) => {
    const oldRank = before.get(entry.playerId) ?? 0; // 0 = unranked
    const newRank = after.get(entry.playerId) ?? 0;
    return {
      playerId: entry.playerId,
      playerName: entry.playerName,
      oldRank,
      newRank,
      // Positive = moved up. Entering or leaving the board isn't a move.
      change: oldRank === 0 || newRank === 0 ? 0 : oldRank - newRank,
      profit: round(profitOf(entry)),
    };
  });

  return changes.sort((a, b) => {
    if (a.newRank === 0) return 1;
    if (b.newRank === 0) return -1;
    return a.newRank - b.newRank;
  });
}

export function computeHighlights(
  entries: SummaryEntryRow[],
  rebuysByPlayer: Map<string, number>
): SessionHighlights {
  if (entries.length === 0) {
    return {
      biggestWinner: { playerId: '', name: 'N/A', profit: 0 },
      biggestLoser: { playerId: '', name: 'N/A', profit: 0 },
    };
  }

  let winner = entries[0];
  let loser = entries[0];
  for (const entry of entries) {
    if (profitOf(entry) > profitOf(winner)) winner = entry;
    if (profitOf(entry) < profitOf(loser)) loser = entry;
  }

  const highlights: SessionHighlights = {
    biggestWinner: {
      playerId: winner.playerId,
      name: winner.playerName,
      profit: round(profitOf(winner)),
    },
    biggestLoser: {
      playerId: loser.playerId,
      name: loser.playerName,
      profit: round(profitOf(loser)),
    },
  };

  let mostRebuys: SummaryEntryRow | null = null;
  let maxRebuys = 0;
  for (const entry of entries) {
    const rebuys = rebuysByPlayer.get(entry.playerId) ?? 0;
    if (rebuys > maxRebuys) {
      maxRebuys = rebuys;
      mostRebuys = entry;
    }
  }

  if (mostRebuys && maxRebuys > 0) {
    highlights.mostRebuys = {
      playerId: mostRebuys.playerId,
      name: mostRebuys.playerName,
      rebuys: maxRebuys,
    };
  }

  return highlights;
}

/** Look-back window for streak detection, matching the previous implementation. */
const STREAK_LOOKBACK = 10;
/** Streaks shorter than this aren't worth reporting. */
const STREAK_MIN = 2;

export function computeStreakUpdates(
  history: SummarySessionRow[],
  entries: SummaryEntryRow[],
  cutoff: string
): StreakUpdate[] {
  const upTo = sessionsUpTo(history, cutoff, false);
  const streaks: StreakUpdate[] = [];

  for (const entry of entries) {
    const profit = profitOf(entry);
    if (profit === 0) continue; // break-even is neither a win nor a loss

    // This player's recent results, newest first.
    const results = chronological(upTo)
      .filter((s) => s.entries.some((e) => e.playerId === entry.playerId))
      .reverse()
      .slice(0, STREAK_LOOKBACK)
      .map((s) => profitOf(s.entries.find((e) => e.playerId === entry.playerId)!));

    const type: 'win' | 'loss' = profit > 0 ? 'win' : 'loss';

    let count = 0;
    for (const p of results) {
      if (p === 0) continue;
      if ((p > 0 ? 'win' : 'loss') !== type) break;
      count++;
    }

    if (count < STREAK_MIN) continue;

    // "New" means the run started tonight — the previous night went the other way.
    let isNew = true;
    if (results.length > 1) {
      const prev = results[1];
      const prevType = prev === 0 ? null : prev > 0 ? 'win' : 'loss';
      isNew = prevType !== null && prevType !== type;
    }

    streaks.push({
      playerId: entry.playerId,
      playerName: entry.playerName,
      type,
      count,
      isNew,
    });
  }

  return streaks;
}

const GAME_MILESTONES = [10, 25, 50, 100];
/** Tuned for a low-stakes home game. */
const PROFIT_MILESTONES = [50, 100, 250, 500];

export function computeMilestones(
  history: SummarySessionRow[],
  entries: SummaryEntryRow[],
  cutoff: string,
  rankingsBefore: Map<string, number>,
  rankingsAfter: Map<string, number>
): Milestone[] {
  const upTo = sessionsUpTo(history, cutoff, false);
  const milestones: Milestone[] = [];

  for (const entry of entries) {
    const profit = profitOf(entry);

    const played = upTo
      .filter((s) => s.entries.some((e) => e.playerId === entry.playerId))
      .map((s) => profitOf(s.entries.find((e) => e.playerId === entry.playerId)!));

    const totalGames = played.length;
    const totalProfit = played.reduce((sum, p) => sum + p, 0);
    const bestSession = played.length ? Math.max(...played) : profit;

    if (profit > 0 && profit === bestSession) {
      milestones.push({
        playerId: entry.playerId,
        playerName: entry.playerName,
        type: 'best_session',
        description: 'Best session ever!',
        value: round(profit),
      });
    }

    for (const m of GAME_MILESTONES) {
      if (totalGames === m) {
        milestones.push({
          playerId: entry.playerId,
          playerName: entry.playerName,
          type: 'total_games',
          description: `${m} games played!`,
          value: m,
        });
      }
    }

    for (const m of PROFIT_MILESTONES) {
      // Crossed tonight: at or above now, below it before this session.
      if (totalProfit >= m && totalProfit - profit < m) {
        milestones.push({
          playerId: entry.playerId,
          playerName: entry.playerName,
          type: 'total_profit',
          description: `Crossed $${m} total profit!`,
          value: m,
        });
      }
    }

    const rank = rankingsAfter.get(entry.playerId);
    // Nobody was ranked before a season's opening night, so making the top 3 on
    // it is not news.
    if (rank && rank <= 3 && rankingsBefore.size > 0) {
      const prevRank = rankingsBefore.get(entry.playerId);
      if (!prevRank || prevRank > 3) {
        milestones.push({
          playerId: entry.playerId,
          playerName: entry.playerName,
          type: 'top_3',
          description: 'Made it to top 3!',
          value: rank,
        });
      }
    }
  }

  return milestones;
}
