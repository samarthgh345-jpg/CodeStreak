import { Router } from 'express';
import {
  getSubscription,
  getSubscriptionPlans,
  createRazorpayCustomer,
  createRazorpaySubscription,
  handleRazorpayWebhook,
  getEntitlements,
  cancelSubscription,
  resumeCancellation,
  getPaymentHistory,
  changePlan,
} from '../controllers/subscriptionController';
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

router.get('/subscription', requireAuth, getSubscription);
router.get('/subscription/plans', getSubscriptionPlans);
router.get('/subscription/entitlements', requireAuth, getEntitlements);
router.get('/subscription/payments', requireAuth, getPaymentHistory);
router.post('/subscription/cancel', requireAuth, authLimiter, cancelSubscription);
router.post('/subscription/resume', requireAuth, authLimiter, resumeCancellation);
router.post('/subscription/change-plan', requireAuth, authLimiter, changePlan);

// Razorpay routes (no auth for webhook)
router.post('/subscription/razorpay/customer', requireAuth, createRazorpayCustomer);
router.post('/subscription/razorpay/create', requireAuth, createRazorpaySubscription);
router.post('/subscription/razorpay/webhook', handleRazorpayWebhook);

export default router;
