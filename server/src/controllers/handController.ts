import { Request, Response, NextFunction } from 'express';
import { handService } from '../services/handService';

export const getHands = async (req: Request, res: Response, next: NextFunction) => {
  try {
    res.json(await handService.list(req.params.sessionId));
  } catch (error) {
    next(error);
  }
};

export const saveHand = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { hand, created } = await handService.save(req.params.sessionId, req.body);
    res.status(created ? 201 : 200).json(hand);
  } catch (error) {
    next(error);
  }
};

export const deleteHand = async (req: Request, res: Response, next: NextFunction) => {
  try {
    await handService.remove(req.params.sessionId, req.params.handId);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
};
