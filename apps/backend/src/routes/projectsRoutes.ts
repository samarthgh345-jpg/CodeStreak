import { Router } from 'express';
import { getProjects } from '../controllers/projectsController';
import { requireAuth } from '../middleware/authMiddleware';

const router = Router();

router.use(requireAuth);

router.get('/', getProjects);

export default router;
