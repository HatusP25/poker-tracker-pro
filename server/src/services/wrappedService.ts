import { prisma } from '../lib/prisma';
import { ValidationError } from '../utils/validators';
import { withDerivedRebuyEvents } from '../utils/rebuys';
import { filterRowsToActive, fetchActivePlayerIds } from './activeRoster';
import { computeBeltLineage, type BanterSessionRow } from './banterService';
import { countPoints } from './seasonPointsService';
import { isOver, isYearNight, seasonEndingIn, yearEnd } from './seasonRules';
import { COMPLETED_SESSION_FILTER } from './statsRules';
import { computeWrapped, type WrappedSessionRow } from './wrappedRules';
import type { WrappedPeriod, WrappedPeriodOption, WrappedResponse } from '../types/wrapped';

export interface WrappedQuery {
  year?: number;
  seasonId?: string;
}

interface Window extends WrappedPeriod {
  byPoints: boolean;
  includes: (night: Date) => boolean;
  /** The belt is as it stood here. */
  end: Date;
}

export class WrappedService {
  /**
   * The whole show in one request. Fetches the group's history once and cuts it
   * in memory: the belt needs every night up to the period's end, and the
   * period picker needs to know which periods have any nights at all.
   */
  async getWrapped(groupId: string, query: WrappedQuery = {}): Promise<WrappedResponse> {
    const [group, seasons, players, activeIds, sessions] = await Promise.all([
      prisma.group.findUnique({ where: { id: groupId } }),
      prisma.season.findMany({ where: { groupId }, orderBy: { startDate: 'desc' } }),
      prisma.player.findMany({ where: { groupId }, select: { id: true, nickname: true } }),
      fetchActivePlayerIds(groupId),
      prisma.session.findMany({
        where: { groupId, ...COMPLETED_SESSION_FILTER },
        include: { entries: { include: { player: true } }, rebuyEvents: true },
        orderBy: { date: 'asc' },
      }),
    ]);
    if (!group) throw new ValidationError('Group not found');

    const nightsIn = (w: Window) => sessions.filter((s) => w.includes(s.date));

    const yearWindow = (year: number): Window => ({
      kind: 'year',
      id: String(year),
      label: String(year),
      byPoints: false,
      includes: (night) => isYearNight(seasons, year, night),
      end: yearEnd(seasons, year),
    });
    const seasonWindow = (s: (typeof seasons)[number]): Window => ({
      kind: 'season',
      id: s.id,
      label: s.name,
      byPoints: s.scoring === 'POINTS',
      includes: (night) => night >= s.startDate && night <= s.endDate,
      end: s.endDate,
    });
    const windows: Window[] = [
      // The group's own seasons once they are over: no show gives the end away early.
      ...seasons.filter((s) => isOver(s)).map(seasonWindow),
      ...[...new Set(sessions.map((s) => s.date.getUTCFullYear()))]
        .sort((a, b) => b - a)
        .map(yearWindow),
    ].filter((w) => nightsIn(w).length > 0);

    let window: Window;
    if (query.seasonId) {
      const season = seasons.find((s) => s.id === query.seasonId);
      if (!season) throw new ValidationError('Season not found for this group');
      window = seasonWindow(season);
    } else {
      // A season counts as the year it ends in.
      const played = windows.map((w) =>
        w.kind === 'year' ? Number(w.id) : w.end.getUTCFullYear()
      );
      const year =
        query.year ?? (played.length ? Math.max(...played) : new Date().getUTCFullYear());
      const season = seasonEndingIn(seasons, year);
      window = yearWindow(year);
      if (season && nightsIn(window).length === 0) window = seasonWindow(season);
    }
    if (window.kind === 'season' && !isOver({ endDate: window.end })) {
      throw new ValidationError(`${window.label} isn’t over. Its Wrapped comes out when it ends.`);
    }

    const rebuysOf = (s: (typeof sessions)[number]) =>
      withDerivedRebuyEvents(s.entries, s.rebuyEvents, group.defaultBuyIn);

    const rows: WrappedSessionRow[] = nightsIn(window).map((s) => {
      const counts = new Map<string, number>();
      for (const r of rebuysOf(s)) counts.set(r.playerId, (counts.get(r.playerId) ?? 0) + 1);
      return {
        id: s.id,
        date: s.date.toISOString(),
        createdAt: s.createdAt.toISOString(),
        entries: s.entries.map((e) => ({
          playerId: e.playerId,
          playerName: e.player.name,
          buyIn: e.buyIn,
          cashOut: e.cashOut,
          rebuyCount: counts.get(e.playerId) ?? 0,
        })),
      };
    });

    const beltRows: BanterSessionRow[] = sessions
      .filter((s) => s.date <= window.end)
      .map((s) => ({
        id: s.id,
        date: s.date.toISOString(),
        createdAt: s.createdAt.toISOString(),
        status: s.status,
        deletedAt: null,
        entries: s.entries.map((e) => ({
          playerId: e.playerId,
          playerName: e.player.name,
          buyIn: e.buyIn,
          cashOut: e.cashOut,
        })),
        rebuyEvents: rebuysOf(s),
      }));

    const periods: WrappedPeriodOption[] = windows.map((w) => ({
      kind: w.kind,
      id: w.id,
      label: w.label,
      nights: nightsIn(w).length,
    }));

    return {
      group: { id: group.id, name: group.name, currency: group.currency },
      periods,
      ...computeWrapped({
        // D-B: a night only departed players attended still counts as a night.
        sessions: filterRowsToActive(rows, activeIds, { dropEmpty: false }),
        // ...but the belt only counts nights somebody still here could have won.
        belt: computeBeltLineage(filterRowsToActive(beltRows, activeIds)),
        period: { kind: window.kind, id: window.id, label: window.label },
        nicknames: new Map(players.map((p) => [p.id, p.nickname])),
        // The whole table's, so before the roster filter: dropping a departed
        // loser would leave everyone else looking like they made money (D-010).
        take: rows.reduce(
          (sum, s) => sum + s.entries.reduce((t, e) => t + e.cashOut - e.buyIn, 0),
          0
        ),
        points: window.byPoints ? countPoints(nightsIn(window)) : null,
      }),
    };
  }
}

export const wrappedService = new WrappedService();
