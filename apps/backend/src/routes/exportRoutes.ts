import { Router } from 'express';
import { exportData } from '../controllers/exportController';
import { requireAuth } from '../middleware/authMiddleware';

const router = Router();

router.get('/export', requireAuth, exportData);

export default router;
