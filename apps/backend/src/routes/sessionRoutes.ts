import { Router } from 'express';
import { createSession, getSessions, getSessionById, getStats, getStreak, getInsights } from '../controllers/sessionController';
import { requireAuth } from '../middleware/authMiddleware';

const router = Router();

router.post('/sessions', requireAuth, createSession);
router.get('/sessions', requireAuth, getSessions);
router.get('/sessions/streak', requireAuth, getStreak);
router.get('/sessions/stats', requireAuth, getStats);
router.get('/sessions/insights', requireAuth, getInsights);
router.get('/sessions/:sessionId', requireAuth, getSessionById);

export default router;
