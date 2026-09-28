import { Router } from 'express';
import { getSubscription, getSubscriptionPlans } from '../controllers/subscriptionController';
import { requireAuth } from '../middleware/authMiddleware';

const router = Router();

router.get('/subscription/plans', getSubscriptionPlans); // Plans can be public
router.get('/subscription', requireAuth, getSubscription);

export default router;
