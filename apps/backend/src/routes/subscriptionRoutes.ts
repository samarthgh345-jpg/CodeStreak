import { Router } from 'express';
import { getSubscription, getSubscriptionPlans, createRazorpayCustomer, createRazorpaySubscription, handleRazorpayWebhook } from '../controllers/subscriptionController';
import { requireAuth } from '../middleware/authMiddleware';
import rateLimit from 'express-rate-limit';

const router = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: process.env.NODE_ENV === 'test' ? 1000 : 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: { message: 'Too many requests, please try again later.' },
  },
});

router.get('/subscription/plans', getSubscriptionPlans); // Plans can be public
router.get('/subscription', requireAuth, getSubscription);
router.post('/subscription/razorpay/customer', requireAuth, authLimiter, createRazorpayCustomer);
router.post('/subscription/razorpay/create', requireAuth, authLimiter, createRazorpaySubscription);
router.post('/subscription/razorpay/webhook', handleRazorpayWebhook);

export default router;
