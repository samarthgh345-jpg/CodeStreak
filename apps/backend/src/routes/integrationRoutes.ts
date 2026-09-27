import { Router } from 'express';
import { requireAuth } from '../middleware/authMiddleware';
import {
  connectGitHub,
  githubCallback,
  getGitHubStatus,
  disconnectGitHub,
  syncGitHub,
  connectLeetCode,
  getLeetCodeStatus,
  disconnectLeetCode,
  syncLeetCode
} from '../controllers/integrationController';

const router = Router();

router.use(requireAuth);

router.get('/github/connect', connectGitHub);
router.post('/github/callback', githubCallback);
router.get('/github', getGitHubStatus);
router.delete('/github', disconnectGitHub);
router.post('/github/sync', syncGitHub);

router.post('/leetcode/connect', connectLeetCode);
router.get('/leetcode', getLeetCodeStatus);
router.delete('/leetcode', disconnectLeetCode);
router.post('/leetcode/sync', syncLeetCode);

export default router;
