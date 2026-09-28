import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { register, login, me, googleLogin, googleLink, getPreferences, updatePreferences, changePassword, updateProfile } from '../controllers/authController';
import { requireAuth } from '../middleware/authMiddleware';

const router = Router();

// Lightweight rate limiting to prevent brute-force attacks on auth endpoints
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 20, // limit each IP to 20 requests per windowMs
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: { message: 'Too many authentication attempts, please try again later.' },
  },
});

router.post('/auth/register', authLimiter, register);
router.post('/auth/login', authLimiter, login);
router.post('/auth/google', authLimiter, googleLogin);
router.post('/auth/google/link', requireAuth, authLimiter, googleLink);
router.get('/auth/me', requireAuth, me);
router.get('/auth/me/preferences', requireAuth, getPreferences);
router.patch('/auth/me/preferences', requireAuth, updatePreferences);
router.patch('/auth/me/profile', requireAuth, updateProfile);
router.post('/auth/me/password', requireAuth, authLimiter, changePassword);

export default router;
