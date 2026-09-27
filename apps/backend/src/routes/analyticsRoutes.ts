import { Router } from 'express';
import { requireAuth } from '../middleware/authMiddleware';
import { getUnifiedAnalytics } from '../controllers/analyticsController';

const router = Router();

router.use(requireAuth);
router.get('/analytics', getUnifiedAnalytics);

export default router;
