import { Router } from 'express';
import { requireAuth } from '../middleware/authMiddleware';
import { getUnifiedActivity } from '../controllers/activityController';

const router = Router();

router.use(requireAuth);

router.get('/activity', getUnifiedActivity);

export default router;
