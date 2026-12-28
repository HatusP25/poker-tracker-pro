import { Router } from 'express';
import {
  getPoolsByGroup,
  createPool,
  updatePool,
  deletePool,
  getStanding,
  getNightContributions,
} from '../controllers/prizePoolController';

const router = Router();

// Literal prefixes first, so they are never read as a pool's :id.
router.get('/groups/:groupId', getPoolsByGroup);
router.get('/sessions/:sessionId', getNightContributions);

router.post('/', createPool);
router.patch('/:id', updatePool);
router.delete('/:id', deletePool);
router.get('/:id/standing', getStanding);

export default router;
