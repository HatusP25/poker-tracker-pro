import { prisma } from '../lib/prisma';
import { ValidationError } from '../utils/validators';
import {
  calculateProfit,
  calculateStreak,
  calculateLongestWinStreak,
  calculateLongestLossStreak,
  round,
} from '../utils/calculations';
import {
  GroupRecords,
  RecordEntry,
  StreakRecord,
  HeadToHeadResponse,
  PairStats,
  PlayerRivalryInsight,
  PlayerForm,
  SeasonRecap,
  SeasonSuperlative,
} from '../types/insights';
import { withDerivedRebuyEvents } from '../utils/rebuys';
import type { PointsRow } from './seasonPointsRules';
import { countRowPoints } from './seasonPointsService';
import { isYearNight, previousSeason, seasonEndingIn, yearRange } from './seasonRules';
import { filterRowsToActive, fetchActivePlayerIds } from './activeRoster';

/**
 * Insights reports night-level totals — `biggestPot`, a season's `totalPot` and
 * `totalSessions`, and the attendance denominators — which D-B says describe the
 * night, not the roster. A night whose whole roster has since been deactivated
 * still happened, so it has to survive the filter with an empty entry list and
 * its recorded `nightPot`. Dropping it hid a $900 pot behind a $20 one.
 *
 * Only `computeBeltLineage` needs the drop, and that lives in banterService.
 */
const KEEP_EMPTY_NIGHTS = { dropEmpty: false } as const;
import { COMPLETED_SESSION_FILTER } from './statsRules';

// ---- Tunable constants ----
export const RECENT_WINDOW = 5;
export const STREAK_BADGE_THRESHOLD = 3;
export const COMEBACK_MIN_REBUYS = 2;
export const ROI_MIN_BUYIN = 1;

// ---- In-memory row shapes (already fetched, DB-agnostic for unit tests) ----
export interface EntryRow {
  playerId: string;
  playerName: string;
  buyIn: number;
  cashOut: number;
  rebuyCount: number;
}

export interface SessionRow {
  id: string;
  date: string; // ISO string
  entries: EntryRow[];
  /**
   * Set by `filterRowsToActive` when deactivation narrowed this row. D-B: the
   * pot and the seat count describe the night, not the roster, so they are read
   * in preference to summing the (possibly narrowed) entries.
   */
  nightPot?: number;
  nightPlayerCount?: number;
}

// ---- Module 1: Records (pure) ----
export function computeRecords(sessions: SessionRow[]): GroupRecords {
  const empty: GroupRecords = {
    biggestWin: null,
    biggestLoss: null,
    biggestComeback: null,
    longestWinStreak: null,
    longestLossStreak: null,
    mostRebuys: null,
    bestRoiNight: null,
    biggestPot: null,
  };
  if (sessions.length === 0) return empty;

  // Sort sessions oldest -> newest so ties resolve to the earliest occurrence.
  const ordered = [...sessions].sort(
    (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
  );

  let biggestWin: RecordEntry | null = null;
  let biggestLoss: RecordEntry | null = null;
  let biggestComeback: RecordEntry | null = null;
  let mostRebuys: RecordEntry | null = null;
  let bestRoiNight: RecordEntry | null = null;
  let biggestPot: GroupRecords['biggestPot'] = null;

  for (const s of ordered) {
    const pot = s.nightPot ?? s.entries.reduce((sum, e) => sum + e.buyIn, 0);
    if (!biggestPot || pot > biggestPot.total) {
      biggestPot = { sessionId: s.id, date: s.date, total: round(pot) };
    }

    for (const e of s.entries) {
      const profit = calculateProfit(e.cashOut, e.buyIn);
      const entry: RecordEntry = {
        playerId: e.playerId,
        playerName: e.playerName,
        sessionId: s.id,
        date: s.date,
        value: round(profit),
      };

      if (!biggestWin || profit > biggestWin.value) biggestWin = { ...entry };
      if (!biggestLoss || profit < biggestLoss.value) biggestLoss = { ...entry };

      if (
        e.rebuyCount >= COMEBACK_MIN_REBUYS &&
        profit > 0 &&
        (!biggestComeback || profit > biggestComeback.value)
      ) {
        biggestComeback = { ...entry };
      }

      if (!mostRebuys || e.rebuyCount > mostRebuys.value) {
        mostRebuys = { ...entry, value: e.rebuyCount };
      }

      if (e.buyIn >= ROI_MIN_BUYIN) {
        const roi = (profit / e.buyIn) * 100;
        if (!bestRoiNight || roi > bestRoiNight.value) {
          bestRoiNight = { ...entry, value: round(roi) };
        }
      }
    }
  }

  return {
    biggestWin,
    biggestLoss,
    biggestComeback,
    longestWinStreak: computeStreakRecord(ordered, 'win'),
    longestLossStreak: computeStreakRecord(ordered, 'loss'),
    mostRebuys,
    bestRoiNight,
    biggestPot,
  };
}

function computeStreakRecord(
  ordered: SessionRow[],
  type: 'win' | 'loss'
): StreakRecord | null {
  // Build per-player result series in chronological order.
  const series = new Map<string, { name: string; results: { profit: number; date: Date }[] }>();
  for (const s of ordered) {
    for (const e of s.entries) {
      if (!series.has(e.playerId)) series.set(e.playerId, { name: e.playerName, results: [] });
      series.get(e.playerId)!.results.push({
        profit: calculateProfit(e.cashOut, e.buyIn),
        date: new Date(s.date),
      });
    }
  }

  let best: StreakRecord | null = null;
  for (const [playerId, { name, results }] of series) {
    const count =
      type === 'win'
        ? calculateLongestWinStreak(results)
        : calculateLongestLossStreak(results);
    if (count > 0 && (!best || count > best.count)) {
      best = { playerId, playerName: name, count };
    }
  }
  return best;
}

// ---- Module 2: Head-to-Head (pure) ----
interface ProfitByPlayer {
  [playerId: string]: { name: string; profit: number };
}

function sessionProfits(s: SessionRow): ProfitByPlayer {
  const out: ProfitByPlayer = {};
  for (const e of s.entries) {
    out[e.playerId] = { name: e.playerName, profit: calculateProfit(e.cashOut, e.buyIn) };
  }
  return out;
}

function pairStats(
  ordered: SessionRow[],
  aId: string,
  bId: string
): PairStats | null {
  let aName = '';
  let bName = '';
  let aWins = 0;
  let bWins = 0;
  let ties = 0;
  let differential = 0;
  // results in chronological order: 'a' | 'b' | 'tie'
  const series: ('a' | 'b' | 'tie')[] = [];

  for (const s of ordered) {
    const p = sessionProfits(s);
    if (!p[aId] || !p[bId]) continue;
    aName = p[aId].name;
    bName = p[bId].name;
    differential += p[aId].profit - p[bId].profit;
    if (p[aId].profit > p[bId].profit) {
      aWins++;
      series.push('a');
    } else if (p[bId].profit > p[aId].profit) {
      bWins++;
      series.push('b');
    } else {
      ties++;
      series.push('tie');
    }
  }

  const shared = aWins + bWins + ties;
  if (shared === 0) return null;

  // Current streak: walk backwards while the same player keeps finishing higher.
  let streakHolder: string | null = null;
  let streakCount = 0;
  for (let i = series.length - 1; i >= 0; i--) {
    const r = series[i];
    if (r === 'tie') break;
    const holder = r === 'a' ? aName : bName;
    if (streakHolder === null) {
      streakHolder = holder;
      streakCount = 1;
    } else if (streakHolder === holder) {
      streakCount++;
    } else {
      break;
    }
  }

  return {
    playerAId: aId,
    playerAName: aName,
    playerBId: bId,
    playerBName: bName,
    sharedSessions: shared,
    aWins,
    bWins,
    ties,
    profitDifferential: round(differential),
    currentStreakHolder: streakHolder,
    currentStreakCount: streakCount,
  };
}

export function computeHeadToHead(
  sessions: SessionRow[],
  playerA?: string,
  playerB?: string
): HeadToHeadResponse {
  const ordered = [...sessions].sort(
    (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
  );

  // Collect all player ids/names seen.
  const names = new Map<string, string>();
  for (const s of ordered) for (const e of s.entries) names.set(e.playerId, e.playerName);
  const ids = [...names.keys()];

  // Requested pair.
  const pair = playerA && playerB ? pairStats(ordered, playerA, playerB) : null;

  // All pairs -> biggest rivalry + per-player tallies.
  let biggestRivalry: PairStats | null = null;
  const winsOver = new Map<string, Map<string, number>>(); // playerId -> oppId -> wins
  const lossesTo = new Map<string, Map<string, number>>(); // playerId -> oppId -> losses
  const ensure = (m: Map<string, Map<string, number>>, k: string) => {
    if (!m.has(k)) m.set(k, new Map());
    return m.get(k)!;
  };

  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      const ps = pairStats(ordered, ids[i], ids[j]);
      if (!ps) continue;
      if (!biggestRivalry || ps.sharedSessions > biggestRivalry.sharedSessions) {
        biggestRivalry = ps;
      }
      const a = ids[i];
      const b = ids[j];
      ensure(winsOver, a).set(b, ps.aWins);
      ensure(lossesTo, a).set(b, ps.bWins);
      ensure(winsOver, b).set(a, ps.bWins);
      ensure(lossesTo, b).set(a, ps.aWins);
    }
  }

  const playerInsights: PlayerRivalryInsight[] = ids.map((id) => {
    let favoriteVictim: PlayerRivalryInsight['favoriteVictim'] = null;
    let bogey: PlayerRivalryInsight['bogey'] = null;
    for (const [oppId, wins] of winsOver.get(id) ?? []) {
      if (wins > 0 && (!favoriteVictim || wins > favoriteVictim.winsOver)) {
        favoriteVictim = { playerId: oppId, playerName: names.get(oppId)!, winsOver: wins };
      }
    }
    for (const [oppId, losses] of lossesTo.get(id) ?? []) {
      if (losses > 0 && (!bogey || losses > bogey.lossesTo)) {
        bogey = { playerId: oppId, playerName: names.get(oppId)!, lossesTo: losses };
      }
    }
    return { playerId: id, playerName: names.get(id)!, bogey, favoriteVictim };
  });

  return { pair, biggestRivalry, playerInsights };
}

// ---- Module 3: Form & Momentum (pure) ----
// playerNames maps id -> name so requested players with zero games still appear.
export function computeForm(
  sessions: SessionRow[],
  activePlayerIds: string[],
  playerNames?: Map<string, string>
): PlayerForm[] {
  const ordered = [...sessions].sort(
    (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
  );

  const names = playerNames ?? new Map<string, string>();
  const seriesByPlayer = new Map<string, { profit: number; date: Date }[]>();
  for (const id of activePlayerIds) seriesByPlayer.set(id, []);

  for (const s of ordered) {
    for (const e of s.entries) {
      if (!names.has(e.playerId)) names.set(e.playerId, e.playerName);
      if (!seriesByPlayer.has(e.playerId)) continue; // not in requested set
      seriesByPlayer.get(e.playerId)!.push({
        profit: calculateProfit(e.cashOut, e.buyIn),
        date: new Date(s.date),
      });
    }
  }

  return activePlayerIds.map((id) => {
    const series = seriesByPlayer.get(id) ?? [];
    const recent = series.slice(-RECENT_WINDOW);
    const recentResults = recent.map((r) => r.profit);
    const recentWins = recentResults.filter((p) => p > 0).length;
    const streak = calculateStreak(series);

    // Trajectory: compare average of the second half vs the first half of the window.
    let trajectory: 'up' | 'down' | 'flat' = 'flat';
    if (recentResults.length >= 2) {
      const mid = Math.floor(recentResults.length / 2);
      const firstHalf = recentResults.slice(0, mid);
      const secondHalf = recentResults.slice(recentResults.length - mid);
      const avg = (arr: number[]) => arr.reduce((s, v) => s + v, 0) / arr.length;
      const diff = avg(secondHalf) - avg(firstHalf);
      if (diff > 0) trajectory = 'up';
      else if (diff < 0) trajectory = 'down';
    }

    let badge: 'heater' | 'slump' | null = null;
    if (streak.type === 'win' && streak.count >= STREAK_BADGE_THRESHOLD) badge = 'heater';
    else if (streak.type === 'loss' && streak.count >= STREAK_BADGE_THRESHOLD) badge = 'slump';

    return {
      playerId: id,
      playerName: names.get(id) ?? '',
      recentResults,
      recentWins,
      recentGames: recentResults.length,
      trajectory,
      currentStreak: streak.count,
      streakType: streak.type,
      badge,
    };
  });
}

// ---- Module 4: Season Recap (pure) ----
interface PlayerTotals {
  playerId: string;
  playerName: string;
  totalProfit: number;
  games: number;
}

function rankByProfit(sessions: SessionRow[]): PlayerTotals[] {
  const totals = new Map<string, PlayerTotals>();
  for (const s of sessions) {
    for (const e of s.entries) {
      const t =
        totals.get(e.playerId) ??
        { playerId: e.playerId, playerName: e.playerName, totalProfit: 0, games: 0 };
      t.totalProfit += calculateProfit(e.cashOut, e.buyIn);
      t.games += 1;
      totals.set(e.playerId, t);
    }
  }
  return [...totals.values()].sort((a, b) => b.totalProfit - a.totalProfit);
}

/** The players of these nights in points-table order, or by profit without a table. */
function rankPlayers(sessions: SessionRow[], table?: PointsRow[]): PlayerTotals[] {
  const byProfit = rankByProfit(sessions);
  if (!table) return byProfit;
  const place = new Map(table.map((row, i) => [row.playerId, i]));
  return byProfit.sort((a, b) => place.get(a.playerId)! - place.get(b.playerId)!);
}

/**
 * `tables` holds the points table of each season decided by points, counted over
 * every player; the sessions decide who is shown.
 */
export function computeSeasonRecap(
  periodSessions: SessionRow[],
  previousSessions: SessionRow[],
  period: string,
  tables: { period?: PointsRow[]; previous?: PointsRow[] } = {}
): SeasonRecap {
  const base: SeasonRecap = {
    period,
    scoring: tables.period ? 'POINTS' : 'MONEY',
    totalSessions: periodSessions.length,
    totalPot: round(
      periodSessions.reduce(
        (sum, s) => sum + (s.nightPot ?? s.entries.reduce((es, e) => es + e.buyIn, 0)),
        0
      )
    ),
    champion: null,
    attendanceKing: null,
    biggestMover: null,
    bestSingleNight: null,
    mostRebuys: null,
  };
  if (periodSessions.length === 0) return base;

  const ranking = rankPlayers(periodSessions, tables.period);

  const first = ranking[0];
  const champion: SeasonSuperlative | null = first
    ? {
        playerId: first.playerId,
        playerName: first.playerName,
        value:
          tables.period?.find((row) => row.playerId === first.playerId)?.points ??
          round(first.totalProfit),
      }
    : null;

  const byGames = [...ranking].sort((a, b) => b.games - a.games);
  const attendanceKing: SeasonSuperlative | null = byGames.length
    ? { playerId: byGames[0].playerId, playerName: byGames[0].playerName, value: byGames[0].games }
    : null;

  // Reuse records computation for best single night + most rebuys within the period.
  const records = computeRecords(periodSessions);
  const bestSingleNight = records.biggestWin;
  const mostRebuys: SeasonSuperlative | null = records.mostRebuys
    ? {
        playerId: records.mostRebuys.playerId,
        playerName: records.mostRebuys.playerName,
        value: records.mostRebuys.value,
      }
    : null;

  // Biggest mover: improvement in rank vs previous period (players present in both).
  let biggestMover: SeasonRecap['biggestMover'] = null;
  if (previousSessions.length) {
    const prevRanking = rankPlayers(previousSessions, tables.previous);
    const prevRank = new Map(prevRanking.map((p, i) => [p.playerId, i + 1]));
    const currRank = new Map(ranking.map((p, i) => [p.playerId, i + 1]));
    for (const p of ranking) {
      const before = prevRank.get(p.playerId);
      const now = currRank.get(p.playerId);
      if (before === undefined || now === undefined) continue;
      const gained = before - now; // positive => improved
      if (gained > 0 && (!biggestMover || gained > biggestMover.positionsGained)) {
        biggestMover = { playerId: p.playerId, playerName: p.playerName, positionsGained: gained };
      }
    }
  }

  return {
    ...base,
    champion,
    attendanceKing,
    biggestMover,
    bestSingleNight,
    mostRebuys,
  };
}

// ---- Data access ----
// Fetch countable sessions for a group as SessionRow[] with rebuy counts.
// In-progress nights are excluded: everyone still at the table has cashOut = 0, so
// including one made every player present look like a catastrophic loss in records,
// rivalries, form and the season recap.
async function fetchSessionRows(
  groupId: string,
  where: { gte?: Date; lte?: Date } = {}
): Promise<(SessionRow & { createdAt: string })[]> {
  const dateFilter =
    where.gte || where.lte
      ? { date: { ...(where.gte && { gte: where.gte }), ...(where.lte && { lte: where.lte }) } }
      : {};

  const sessions = await prisma.session.findMany({
    where: { groupId, ...COMPLETED_SESSION_FILTER, ...dateFilter },
    include: {
      entries: { include: { player: true } },
      rebuyEvents: true,
      group: { select: { defaultBuyIn: true } },
    },
    orderBy: { date: 'asc' },
  });

  return sessions.map((s) => {
    // Sessions that never recorded rebuy events (hand-entered, imported) get them
    // reconstructed here, so records and rivalries see the same counts a
    // live-tracked night would produce.
    const events = withDerivedRebuyEvents(s.entries, s.rebuyEvents, s.group.defaultBuyIn);

    const rebuysByPlayer = new Map<string, number>();
    for (const r of events) {
      rebuysByPlayer.set(r.playerId, (rebuysByPlayer.get(r.playerId) ?? 0) + 1);
    }
    return {
      id: s.id,
      date: s.date.toISOString(),
      createdAt: s.createdAt.toISOString(),
      entries: s.entries.map((e) => ({
        playerId: e.playerId,
        playerName: e.player.name,
        buyIn: e.buyIn,
        cashOut: e.cashOut,
        rebuyCount: rebuysByPlayer.get(e.playerId) ?? 0,
      })),
    };
  });
}

export class InsightsService {
  async getRecords(groupId: string): Promise<GroupRecords> {
    const [rows, activeIds] = await Promise.all([
      fetchSessionRows(groupId),
      fetchActivePlayerIds(groupId),
    ]);
    return computeRecords(filterRowsToActive(rows, activeIds, KEEP_EMPTY_NIGHTS));
  }

  async getHeadToHead(
    groupId: string,
    playerA?: string,
    playerB?: string
  ): Promise<HeadToHeadResponse> {
    const [rows, activeIds] = await Promise.all([
      fetchSessionRows(groupId),
      fetchActivePlayerIds(groupId),
    ]);
    return computeHeadToHead(filterRowsToActive(rows, activeIds, KEEP_EMPTY_NIGHTS), playerA, playerB);
  }

  async getForm(groupId: string): Promise<PlayerForm[]> {
    const [rows, players] = await Promise.all([
      fetchSessionRows(groupId),
      prisma.player.findMany({
        where: { groupId, isActive: true },
        select: { id: true, name: true },
      }),
    ]);
    const activeIds = new Set(players.map((p) => p.id));
    const names = new Map(players.map((p) => [p.id, p.name]));
    return computeForm(
      filterRowsToActive(rows, activeIds, KEEP_EMPTY_NIGHTS),
      players.map((p) => p.id),
      names
    );
  }

  /**
   * Recap for a group-defined season. "Biggest mover" compares against the season
   * that ended most recently before this one — for a group's first season there is
   * nothing to move relative to, so that superlative is simply absent.
   */
  async getSeasonRecapForSeason(groupId: string, seasonId: string): Promise<SeasonRecap> {
    const seasons = await prisma.season.findMany({ where: { groupId } });
    const season = seasons.find((s) => s.id === seasonId);
    if (!season) {
      throw new ValidationError('Season not found for this group');
    }

    const prior = previousSeason(seasons, season);

    const [periodRows, previousRows] = await Promise.all([
      fetchSessionRows(groupId, { gte: season.startDate, lte: season.endDate }),
      prior
        ? fetchSessionRows(groupId, { gte: prior.startDate, lte: prior.endDate })
        : Promise.resolve([]),
    ]);

    // Counted before the roster filter below: hiding a player moves nobody's points.
    const pointsTable = (s: typeof season | null, rows: typeof periodRows) =>
      s?.scoring === 'POINTS' ? countRowPoints(rows).table : undefined;

    const activeIds = await fetchActivePlayerIds(groupId);
    return computeSeasonRecap(
      filterRowsToActive(periodRows, activeIds, KEEP_EMPTY_NIGHTS),
      filterRowsToActive(previousRows, activeIds, KEEP_EMPTY_NIGHTS),
      season.name,
      { period: pointsTable(season, periodRows), previous: pointsTable(prior, previousRows) }
    );
  }

  /**
   * Recap for a calendar year, without the nights that belong to a season of the
   * group's own. If that leaves none, the year is the season that ends in it.
   */
  async getSeasonRecap(groupId: string, year: number): Promise<SeasonRecap> {
    // UTC bounds, because session dates are: local ones moved 1 January into the
    // old year on any server west of UTC.
    const seasons = await prisma.season.findMany({ where: { groupId } });
    const nightsOf = async (y: number) => {
      const { start, end } = yearRange(y);
      const rows = await fetchSessionRows(groupId, { gte: start, lte: end });
      return rows.filter((r) => isYearNight(seasons, y, new Date(r.date)));
    };

    const [periodRows, previousRows] = await Promise.all([nightsOf(year), nightsOf(year - 1)]);
    const season = seasonEndingIn(seasons, year);
    if (periodRows.length === 0 && season) {
      return this.getSeasonRecapForSeason(groupId, season.id);
    }
    const activeIds = await fetchActivePlayerIds(groupId);
    return computeSeasonRecap(
      filterRowsToActive(periodRows, activeIds, KEEP_EMPTY_NIGHTS),
      filterRowsToActive(previousRows, activeIds, KEEP_EMPTY_NIGHTS),
      String(year)
    );
  }
}

export const insightsService = new InsightsService();
