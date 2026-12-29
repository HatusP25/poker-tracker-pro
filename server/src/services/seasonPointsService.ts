import { prisma } from '../lib/prisma';
import { ValidationError } from '../utils/validators';
import { fetchActivePlayerIds } from './activeRoster';
import {
  computeSeasonPoints,
  type NightPoints,
  type PointsNightRow,
  type PointsRow,
  type SeasonPoints,
} from './seasonPointsRules';
import { COMPLETED_SESSION_FILTER } from './statsRules';

/** What counting a night takes: any session fetched with its entries and their players. */
interface PointsSession {
  id: string;
  date: Date;
  createdAt: Date;
  entries: { playerId: string; buyIn: number; cashOut: number; player: { name: string } }[];
}

export interface SeasonPointsResponse {
  seasonId: string;
  nights: NightPoints[];
  /** Everyone who played, so deactivated players are marked rather than left out. */
  table: (PointsRow & { isActive: boolean })[];
  /** Who is hunted on the next night. */
  hunted: Pick<PointsRow, 'playerId' | 'playerName' | 'points'> | null;
}

const toPointsNight = ({ id, date, createdAt, entries }: PointsSession): PointsNightRow => ({
  sessionId: id,
  date,
  createdAt,
  entries: entries.map(({ playerId, buyIn, cashOut, player }) => ({
    playerId,
    playerName: player.name,
    buyIn,
    cashOut,
  })),
});

/**
 * Points for nights a caller has already fetched. They must be every completed,
 * non-deleted night of one season or pool (or all of them up to a date), with
 * every player, active or not: hide deactivated players afterwards, or everyone
 * else's points move.
 */
export const countPoints = (sessions: PointsSession[]): SeasonPoints =>
  computeSeasonPoints(sessions.map(toPointsNight));

/** `countPoints` for nights already turned into rows, under the same conditions. */
export const countRowPoints = (
  rows: { id: string; date: string; createdAt: string; entries: PointsNightRow['entries'] }[]
): SeasonPoints =>
  computeSeasonPoints(
    rows.map(({ id, date, createdAt, entries }) => ({
      sessionId: id,
      date: new Date(date),
      createdAt: new Date(createdAt),
      entries,
    }))
  );

export class SeasonPointsService {
  /** Counted whatever the season's scoring; the caller decides whether it matters. */
  async forSeason(season: {
    groupId: string;
    startDate: Date;
    endDate: Date;
  }): Promise<SeasonPoints> {
    const sessions = await prisma.session.findMany({
      where: {
        groupId: season.groupId,
        date: { gte: season.startDate, lte: season.endDate },
        ...COMPLETED_SESSION_FILTER,
      },
      include: { entries: { include: { player: { select: { name: true } } } } },
    });
    return countPoints(sessions);
  }

  async getSeasonPoints(seasonId: string): Promise<SeasonPointsResponse> {
    const season = await prisma.season.findUnique({ where: { id: seasonId } });
    if (!season) {
      throw new ValidationError('Season not found');
    }

    const [{ nights, table, huntedId }, activeIds] = await Promise.all([
      this.forSeason(season),
      fetchActivePlayerIds(season.groupId),
    ]);
    const hunted = table.find((row) => row.playerId === huntedId);

    return {
      seasonId,
      nights,
      table: table.map((row) => ({ ...row, isActive: activeIds.has(row.playerId) })),
      hunted: hunted
        ? { playerId: hunted.playerId, playerName: hunted.playerName, points: hunted.points }
        : null,
    };
  }
}

export const seasonPointsService = new SeasonPointsService();
