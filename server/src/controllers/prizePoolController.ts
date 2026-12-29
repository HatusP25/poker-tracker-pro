import { Request, Response, NextFunction } from 'express';
import { prizePoolService } from '../services/prizePoolService';

export const getPoolsByGroup = async (req: Request, res: Response, next: NextFunction) => {
  try {
    res.json(await prizePoolService.getPoolsByGroup(req.params.groupId));
  } catch (error) {
    next(error);
  }
};

export const createPool = async (req: Request, res: Response, next: NextFunction) => {
  try {
    res.status(201).json(await prizePoolService.createPool(req.body));
  } catch (error) {
    next(error);
  }
};

export const updatePool = async (req: Request, res: Response, next: NextFunction) => {
  try {
    res.json(await prizePoolService.updatePool(req.params.id, req.body));
  } catch (error) {
    next(error);
  }
};

export const deletePool = async (req: Request, res: Response, next: NextFunction) => {
  try {
    await prizePoolService.deletePool(req.params.id);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
};

export const getStanding = async (req: Request, res: Response, next: NextFunction) => {
  try {
    res.json(await prizePoolService.getStanding(req.params.id));
  } catch (error) {
    next(error);
  }
};

export const getNightContributions = async (req: Request, res: Response, next: NextFunction) => {
  try {
    res.json(await prizePoolService.getNightContributions(req.params.sessionId));
  } catch (error) {
    next(error);
  }
};
