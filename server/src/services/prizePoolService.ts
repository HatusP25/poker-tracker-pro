import { prisma } from '../lib/prisma';
import { ValidationError } from '../utils/validators';
import { countPoints } from './seasonPointsService';
import { normaliseRange, findOverlap, pointsSeasonAt } from './seasonRules';
import { COMPLETED_SESSION_FILTER } from './statsRules';
import {
  computePoolStanding,
  nightContributions,
  type NightContributions,
  type PoolNightRow,
  type PoolStanding,
  type PoolTerms,
} from './prizePoolRules';

/**
 * CRUD for a group's prize pools, and the figures recounted from its nights.
 *
 * Only the settings are stored (one row per year), so correcting, reopening or
 * deleting a night corrects the pool by itself. Nothing here writes to a session,
 * and settlements and statistics never see the contributions.
 */

const DEFAULT_TERMS = {
  contribution: 0.5,
  trophyCost: 0,
  firstPct: 50,
  secondPct: 30,
  thirdPct: 20,
};

type PoolInput = Partial<PoolTerms> & {
  startDate?: string | Date;
  endDate?: string | Date;
};

const isAmount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

/** A finite amount with no fraction of a cent; the tolerance lets 0.29 or 1.1 through. */
const isWholeCents = (value: unknown): value is number =>
  isAmount(value) && Math.abs(value * 100 - Math.round(value * 100)) < 1e-7;

const isPercentage = (value: unknown): boolean =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 100;

const assertTerms = (terms: PoolTerms): void => {
  if (!isWholeCents(terms.contribution) || terms.contribution < 0.01) {
    throw new ValidationError('Contribution must be at least one cent, in whole cents');
  }
  if (!isWholeCents(terms.baseBuyIn) || terms.baseBuyIn < 0.01) {
    throw new ValidationError('"For every" must be at least one cent, in whole cents');
  }
  if (!isWholeCents(terms.trophyCost) || terms.trophyCost < 0) {
    throw new ValidationError('Trophy cost must be zero or more, in whole cents');
  }
  const split = [terms.firstPct, terms.secondPct, terms.thirdPct];
  if (!split.every(isPercentage) || split.reduce((sum, pct) => sum + pct, 0) !== 100) {
    throw new ValidationError('The split must be whole percentages adding up to 100');
  }
};

/** Whole UTC days. `null` and numbers are refused, or they would read as 1970. */
const poolRange = (startDate: unknown, endDate: unknown) => {
  const isDate = (value: unknown) => typeof value === 'string' || value instanceof Date;
  if (!isDate(startDate) || !isDate(endDate)) {
    throw new ValidationError('A prize pool needs a start date and an end date');
  }
  return normaliseRange(startDate as string | Date, endDate as string | Date, 'Prize pool');
};

/** The supplied value, or the fallback only when none was supplied at all. */
const pick = <T>(value: T | undefined, fallback: T): T =>
  value === undefined ? fallback : value;

const mergeTerms = (data: PoolInput, fallback: PoolTerms): PoolTerms => ({
  contribution: pick(data.contribution, fallback.contribution),
  baseBuyIn: pick(data.baseBuyIn, fallback.baseBuyIn),
  trophyCost: pick(data.trophyCost, fallback.trophyCost),
  firstPct: pick(data.firstPct, fallback.firstPct),
  secondPct: pick(data.secondPct, fallback.secondPct),
  thirdPct: pick(data.thirdPct, fallback.thirdPct),
});

const NIGHT_INCLUDE = {
  entries: {
    include: { player: { select: { name: true, isActive: true } } },
    orderBy: { player: { name: 'asc' } },
  },
} as const;

const toNightRow = (session: {
  id: string;
  entries: {
    playerId: string;
    buyIn: number;
    cashOut: number;
    player: { name: string; isActive: boolean };
  }[];
}): PoolNightRow => ({
  sessionId: session.id,
  entries: session.entries.map(({ playerId, buyIn, cashOut, player }) => ({
    playerId,
    playerName: player.name,
    isActive: player.isActive,
    buyIn,
    cashOut,
  })),
});

export class PrizePoolService {
  /** Newest first, like seasons. */
  async getPoolsByGroup(groupId: string) {
    return prisma.prizePool.findMany({
      where: { groupId },
      orderBy: { startDate: 'desc' },
    });
  }

  async createPool(data: PoolInput & { groupId?: string }) {
    const { groupId } = data;
    const group =
      typeof groupId === 'string'
        ? await prisma.group.findUnique({ where: { id: groupId } })
        : null;
    if (!group) {
      throw new ValidationError('Group not found');
    }

    const { start, end } = poolRange(data.startDate, data.endDate);
    // The group's buy-in is copied, so changing it later does not recount the year.
    const terms = mergeTerms(data, { ...DEFAULT_TERMS, baseBuyIn: group.defaultBuyIn });
    assertTerms(terms);
    await this.assertNoOverlap(group.id, { id: '', startDate: start, endDate: end });

    return prisma.prizePool.create({
      data: { groupId: group.id, startDate: start, endDate: end, ...terms },
    });
  }

  /** The group of a pool never changes. The merged result is what gets validated. */
  async updatePool(id: string, data: PoolInput) {
    const existing = await this.findPool(id);

    const { start, end } = poolRange(
      pick(data.startDate, existing.startDate),
      pick(data.endDate, existing.endDate)
    );
    const terms = mergeTerms(data, existing);
    assertTerms(terms);
    await this.assertNoOverlap(existing.groupId, { id, startDate: start, endDate: end });

    return prisma.prizePool.update({
      where: { id },
      data: { startDate: start, endDate: end, ...terms },
    });
  }

  /** Removes the settings only; no night is touched. */
  async deletePool(id: string) {
    await this.findPool(id);
    return prisma.prizePool.delete({ where: { id } });
  }

  /**
   * What has collected from completed nights, and who would win it today. Points
   * decide when the pool's first day falls in a points season.
   */
  async getStanding(id: string): Promise<PoolStanding> {
    const pool = await this.findPool(id);
    const [sessions, seasons] = await Promise.all([
      prisma.session.findMany({
        where: {
          groupId: pool.groupId,
          date: { gte: pool.startDate, lte: pool.endDate },
          ...COMPLETED_SESSION_FILTER,
        },
        include: NIGHT_INCLUDE,
      }),
      prisma.season.findMany({ where: { groupId: pool.groupId } }),
    ]);
    const byPoints = pointsSeasonAt(seasons, pool.startDate) !== null;

    return computePoolStanding(
      sessions.map(toNightRow),
      pool,
      byPoints ? countPoints(sessions).table : null
    );
  }

  /**
   * What each player owes for one night, live or finished. Null for a deleted
   * night and for one no pool covers.
   */
  async getNightContributions(sessionId: string): Promise<NightContributions | null> {
    const session = await prisma.session.findUnique({
      where: { id: sessionId },
      include: NIGHT_INCLUDE,
    });
    if (!session) {
      throw new ValidationError('Session not found');
    }
    if (session.deletedAt) return null;

    const pool = await prisma.prizePool.findFirst({
      where: {
        groupId: session.groupId,
        startDate: { lte: session.date },
        endDate: { gte: session.date },
      },
    });

    return pool ? nightContributions(toNightRow(session), pool) : null;
  }

  private async findPool(id: string) {
    const pool = await prisma.prizePool.findUnique({ where: { id } });
    if (!pool) {
      throw new ValidationError('Prize pool not found');
    }
    return pool;
  }

  private async assertNoOverlap(
    groupId: string,
    candidate: { id: string; startDate: Date; endDate: Date }
  ) {
    const existing = await prisma.prizePool.findMany({ where: { groupId } });
    if (findOverlap(existing, candidate)) {
      throw new ValidationError(
        "That range overlaps another prize pool. Pools can't share days, or a night " +
          'would pay into two of them.'
      );
    }
  }
}

export const prizePoolService = new PrizePoolService();
