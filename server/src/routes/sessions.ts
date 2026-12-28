import { Router } from 'express';
import {
  getSessionsByGroup,
  getSessionById,
  createSession,
  updateSession,
  deleteSession,
  updateSessionEntry,
  deleteSessionEntry,
  addSessionEntry,
  restoreSession,
  updateSettlementPaid,
} from '../controllers/sessionController';
import { deleteHand, getHands, saveHand } from '../controllers/handController';

const router = Router();

// Group sessions
router.get('/groups/:groupId/sessions', getSessionsByGroup);

// Individual sessions
router.get('/:id', getSessionById);
router.post('/', createSession);
router.patch('/:id', updateSession);
router.delete('/:id', deleteSession);
router.patch('/:id/restore', restoreSession);

// Session entries
router.post('/:sessionId/entries', addSessionEntry);
router.patch('/entries/:entryId', updateSessionEntry);
router.delete('/entries/:entryId', deleteSessionEntry);

// Hands saved from the live odds calculator
router.get('/:sessionId/hands', getHands);
router.post('/:sessionId/hands', saveHand);
router.delete('/:sessionId/hands/:handId', deleteHand);

// Settlement paid/pending status
router.patch('/:sessionId/settlements/:index', updateSettlementPaid);

export default router;
