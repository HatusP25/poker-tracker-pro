import { Request, Response, NextFunction } from 'express';
import { statsService } from '../services/statsService';
import { sessionSummaryService } from '../services/sessionSummaryService';
import { insightsService } from '../services/insightsService';
import { banterService } from '../services/banterService';
import { anglesService } from '../services/anglesService';
import { seasonPointsService } from '../services/seasonPointsService';
import { wrappedService } from '../services/wrappedService';
import { ValidationError } from '../utils/validators';
import { normaliseRange } from '../services/seasonRules';
import { LeaderboardTimeframe } from '../types';

const parseYear = (value: unknown): number | undefined => {
  if (value === undefined) return undefined;
  const year = typeof value === 'string' ? Number.parseInt(value, 10) : NaN;
  if (!(year >= 1970 && year <= 9999)) throw new ValidationError('year must be a four-digit year');
  return year;
};

const VALID_LEADERBOARD_TIMEFRAMES: LeaderboardTimeframe[] = ['all', 'year', 'month', 'week'];

export const getPlayerStats = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const { from, to } = req.query;
    let range: { start: Date; end: Date } | undefined;
    if (from !== undefined || to !== undefined) {
      if (typeof from !== 'string' || typeof to !== 'string') {
        res.status(400).json({ error: 'from and to must be given together, as YYYY-MM-DD' });
        return;
      }
      range = normaliseRange(from, to);
    }
    const stats = await statsService.getPlayerStats(id, range, parseYear(req.query.year));
    res.json(stats);
  } catch (error) {
    next(error);
  }
};

export const getLeaderboard = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { groupId } = req.params;
    const minGames = req.query.minGames ? parseInt(req.query.minGames as string) : 0;
    const timeframeParam = (req.query.timeframe as string) || 'all';

    if (!VALID_LEADERBOARD_TIMEFRAMES.includes(timeframeParam as LeaderboardTimeframe)) {
      res.status(400).json({
        error: `Invalid timeframe. Must be one of: ${VALID_LEADERBOARD_TIMEFRAMES.join(', ')}`,
      });
      return;
    }

    const leaderboard = await statsService.getLeaderboard(
      groupId,
      minGames,
      timeframeParam as LeaderboardTimeframe
    );
    res.json(leaderboard);
  } catch (error) {
    next(error);
  }
};

export const getSessionStats = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const stats = await statsService.getSessionStats(id);
    res.json(stats);
  } catch (error) {
    next(error);
  }
};

export const getDashboardStats = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { groupId } = req.params;
    const stats = await statsService.getDashboardStats(groupId);
    res.json(stats);
  } catch (error) {
    next(error);
  }
};

export const checkSessionBalance = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const threshold = req.query.threshold ? parseFloat(req.query.threshold as string) : 1;
    const balanceCheck = await statsService.checkSessionBalance(id, threshold);
    res.json(balanceCheck);
  } catch (error) {
    next(error);
  }
};


export const getPlayerStreaks = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { groupId } = req.params;
    const streaks = await statsService.getPlayerStreaks(groupId);
    res.json(streaks);
  } catch (error) {
    next(error);
  }
};


export const getPlayerPerformanceTrend = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { playerId } = req.params;
    const trend = await statsService.getPlayerPerformanceTrend(playerId);
    res.json(trend);
  } catch (error) {
    next(error);
  }
};

export const getSessionSummary = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { sessionId } = req.params;
    const { groupId } = req.query;

    if (!groupId || typeof groupId !== 'string') {
      res.status(400).json({ error: 'groupId query parameter is required' });
      return;
    }

    const summary = await sessionSummaryService.getSessionSummary(sessionId, groupId);
    res.json(summary);
  } catch (error) {
    next(error);
  }
};

export const getGroupRecords = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { groupId } = req.params;
    const records = await insightsService.getRecords(groupId);
    res.json(records);
  } catch (error) {
    next(error);
  }
};

export const getGroupHeadToHead = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { groupId } = req.params;
    const playerA = typeof req.query.playerA === 'string' ? req.query.playerA : undefined;
    const playerB = typeof req.query.playerB === 'string' ? req.query.playerB : undefined;
    const result = await insightsService.getHeadToHead(groupId, playerA, playerB);
    res.json(result);
  } catch (error) {
    next(error);
  }
};

export const getGroupForm = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { groupId } = req.params;
    const form = await insightsService.getForm(groupId);
    res.json(form);
  } catch (error) {
    next(error);
  }
};

export const getSeasonRecap = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { groupId } = req.params;
    // A group-defined season wins when asked for; otherwise fall back to a
    // calendar year, which is what every group had before seasons existed.
    const seasonId = req.query.seasonId as string | undefined;
    if (seasonId) {
      res.json(await insightsService.getSeasonRecapForSeason(groupId, seasonId));
      return;
    }
    const year = req.query.year ? parseInt(req.query.year as string) : new Date().getFullYear();
    const recap = await insightsService.getSeasonRecap(groupId, year);
    res.json(recap);
  } catch (error) {
    next(error);
  }
};

/** The points table of a season, whichever way the season itself is decided. */
export const getSeasonPoints = async (req: Request, res: Response, next: NextFunction) => {
  try {
    res.json(await seasonPointsService.getSeasonPoints(req.params.seasonId));
  } catch (error) {
    next(error);
  }
};

/** Poker Wrapped: a season, a year, or (with neither) the latest year played. */
export const getGroupWrapped = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { groupId } = req.params;
    const seasonId = typeof req.query.seasonId === 'string' ? req.query.seasonId : undefined;
    const year = parseYear(req.query.year);
    res.json(await wrappedService.getWrapped(groupId, { seasonId, year }));
  } catch (error) {
    next(error);
  }
};

export const getGroupBelt = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { groupId } = req.params;
    const belt = await banterService.getBelt(groupId);
    res.json(belt);
  } catch (error) {
    next(error);
  }
};

/**
 * The whole angles matrix for a group in one request — splits, attendance,
 * droughts, rebuy dollars, departures, night ranks, co-attendance and each
 * player's scored story angles.
 */
export const getGroupAngles = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { groupId } = req.params;
    const angles = await anglesService.getGroupAngles(groupId);
    res.json(angles);
  } catch (error) {
    next(error);
  }
};

export const getGroupAchievements = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { groupId } = req.params;
    const achievements = await banterService.getAchievements(groupId);
    res.json(achievements);
  } catch (error) {
    next(error);
  }
};
