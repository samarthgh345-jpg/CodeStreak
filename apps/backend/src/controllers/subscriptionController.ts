import { Request, Response, NextFunction } from 'express';
import { EntitlementService } from '../services/entitlementService';
import { z } from 'zod';

import { PLANS, PlanId } from '../config/plans';
import { Subscription } from '../models/Subscription';
import { Payment } from '../models/Payment';
import { User } from '../models/User';
import { getRazorpayClient } from '../services/razorpayService';
import crypto from 'crypto';

// Safe fields to expose in payment history responses
const PAYMENT_SAFE_FIELDS = 'providerPaymentId amount currency status paidAt createdAt';

export async function getSubscription(req: Request, res: Response, next: NextFunction) {
  try {
    const { userId } = req.user!;
    
    let sub = await Subscription.findOne({ userId });
    
    // If no subscription exists, we treat them as FREE dynamically.
    const planId = sub?.plan ?? 'FREE';
    const config = EntitlementService.getPlanConfig(planId);
    const entitlements = await EntitlementService.getUserEntitlements(userId);

    return res.status(200).json({
      success: true,
      data: {
        subscription: {
          plan: {
            id: config.id,
            name: config.name,
            price: config.price,
            currency: config.currency,
          },
          status: sub ? sub.status : 'ACTIVE', // Default ACTIVE for free
          provider: sub ? sub.provider : null,
          currentPeriodStart: sub?.currentPeriodStart ?? null,
          currentPeriodEnd: sub?.currentPeriodEnd ?? null,
          cancelAtPeriodEnd: sub?.cancelAtPeriodEnd ?? false,
          entitlements: {
            sourceLimit: entitlements.sourceLimit,
            historyDays: entitlements.historyDays,
            ...entitlements.features,
          },
        },
      },
    });
  } catch (error) {
    return next(error);
  }
}

export async function getSubscriptionPlans(req: Request, res: Response, next: NextFunction) {
  try {
    // Return all plan configurations publicly.
    // Convert the record into an array of plans
    const plans = Object.values(PLANS);
    
    return res.status(200).json({
      success: true,
      data: {
        plans,
      },
    });
  } catch (error) {
    return next(error);
  }
}

export async function createRazorpayCustomer(req: Request, res: Response, next: NextFunction) {
  try {
    const { userId } = req.user!;
    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ success: false, error: { message: 'User not found.' } });
    }

    let sub = await Subscription.findOne({ userId });

    if (sub && sub.providerCustomerId) {
      return res.status(200).json({
        success: true,
        data: { customerId: sub.providerCustomerId },
      });
    }

    const rzp = getRazorpayClient();
    const customer = await rzp.customers.create({
      name: user.displayName || user.email.split('@')[0],
      email: user.email,
    } as any) as any;

    if (!sub) {
      sub = new Subscription({
        userId,
        plan: 'FREE',
        status: 'ACTIVE',
        provider: 'RAZORPAY',
        providerCustomerId: customer.id,
      });
      await sub.save();
    } else {
      sub.provider = 'RAZORPAY';
      sub.providerCustomerId = customer.id;
      await sub.save();
    }

    return res.status(200).json({
      success: true,
      data: { customerId: customer.id },
    });
  } catch (error) {
    return next(error);
  }
}

const createSubscriptionSchema = z.object({
  plan: z.enum(['DEVELOPER', 'PRO', 'BUILDER']),
});

export async function createRazorpaySubscription(req: Request, res: Response, next: NextFunction) {
  try {
    const { userId } = req.user!;
    const parsed = createSubscriptionSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: { message: 'Invalid plan selected.' } });
    }

    const { plan } = parsed.data;
    const planConfig = PLANS[plan as PlanId];
    
    if (!planConfig || !planConfig.razorpayPlanId) {
      return res.status(400).json({ success: false, error: { message: 'This plan is currently unavailable for purchase.' } });
    }

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ success: false, error: { message: 'User not found.' } });
    }

    let sub = await Subscription.findOne({ userId });
    let customerId = sub?.providerCustomerId;

    const rzp = getRazorpayClient();

    if (!customerId) {
      const customer = await rzp.customers.create({
        name: user.displayName || user.email.split('@')[0],
        email: user.email,
      } as any) as any;
      customerId = customer.id;
    }

    const subscription = await rzp.subscriptions.create({
      plan_id: planConfig.razorpayPlanId,
      customer_id: customerId,
      total_count: 1200, // razorpay requires this, usually 1200 (100 years of monthly)
    } as any) as any;

    if (!sub) {
      sub = new Subscription({
        userId,
        plan: plan as PlanId,
        status: 'TRIALING',
        provider: 'RAZORPAY',
        providerCustomerId: customerId,
        providerSubscriptionId: subscription.id,
      });
    } else {
      sub.plan = plan as PlanId;
      sub.status = 'TRIALING';
      sub.provider = 'RAZORPAY';
      sub.providerCustomerId = customerId;
      sub.providerSubscriptionId = subscription.id;
    }
    await sub.save();

    return res.status(200).json({
      success: true,
      data: {
        subscriptionId: subscription.id,
        plan,
        status: 'created',
      },
    });
  } catch (error) {
    return next(error);
  }
}

export async function handleRazorpayWebhook(req: Request, res: Response, next: NextFunction) {
  try {
    const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
    const signature = req.headers['x-razorpay-signature'] as string;
    const rawBody = (req as any).rawBody;

    if (!secret || !signature || !rawBody) {
      return res.status(400).json({ success: false, error: { message: 'Invalid webhook request' } });
    }

    const expectedSignature = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
    if (expectedSignature !== signature) {
      return res.status(400).json({ success: false, error: { message: 'Invalid signature' } });
    }

    const event = req.body;
    
    // We only process if it has an event name
    if (!event || !event.event) {
      return res.status(200).json({ received: true });
    }

    switch (event.event) {
      case 'subscription.activated':
      case 'subscription.charged':
      case 'subscription.completed':
      case 'subscription.authenticated':
      case 'subscription.pending':
      case 'subscription.halted':
      case 'subscription.cancelled': {
        const subData = event.payload.subscription?.entity;
        if (!subData) break;
        const subId = subData.id;

        const sub = await Subscription.findOne({ providerSubscriptionId: subId });
        if (sub) {
          if (
            event.event === 'subscription.activated' ||
            event.event === 'subscription.charged' ||
            event.event === 'subscription.authenticated'
          ) {
            // Only update status if not already ACTIVE — avoids resetting cancelAtPeriodEnd
            // or other local state changes caused by a duplicate/replay event.
            if (sub.status !== 'ACTIVE') {
              sub.status = 'ACTIVE';
            }
            // cancelAtPeriodEnd must NOT be reset here — it is managed only by
            // explicit cancel/resume controller actions.
          } else if (event.event === 'subscription.cancelled') {
            sub.status = 'CANCELLED';
            // Actual provider-side cancellation: clear the scheduled flag
            sub.cancelAtPeriodEnd = false;
          } else if (event.event === 'subscription.halted') {
            if (sub.status !== 'HALTED') sub.status = 'HALTED';
          } else if (event.event === 'subscription.completed') {
            if (sub.status !== 'COMPLETED') sub.status = 'COMPLETED';
          } else if (event.event === 'subscription.pending') {
            // Map Razorpay pending → TRIALING (waiting for auth/first charge)
            if (sub.status !== 'TRIALING') sub.status = 'TRIALING';
          }

          if (subData.current_start) {
            sub.currentPeriodStart = new Date(subData.current_start * 1000);
          }
          if (subData.current_end) {
            sub.currentPeriodEnd = new Date(subData.current_end * 1000);
          }
          await sub.save();
        }

        if (event.event === 'subscription.charged') {
          const paymentData = event.payload.payment?.entity;
          if (paymentData && sub) {
            // Idempotent: skip if we already recorded this payment
            const existingPayment = await Payment.findOne({ providerPaymentId: paymentData.id });
            if (!existingPayment) {
              await Payment.create({
                userId: sub.userId,
                subscriptionId: sub._id,
                provider: 'RAZORPAY',
                providerPaymentId: paymentData.id,
                amount: paymentData.amount / 100,
                currency: paymentData.currency,
                status: 'SUCCESS',
                paidAt: new Date(paymentData.created_at * 1000),
                // Store only non-sensitive payment entity fields
                metadata: {
                  id: paymentData.id,
                  order_id: paymentData.order_id,
                  method: paymentData.method,
                  bank: paymentData.bank,
                  wallet: paymentData.wallet,
                },
              });
            }
          }
        }
        break;
      }

      case 'subscription.updated': {
        // Fired after a plan-change is applied by Razorpay.
        // Update local plan to match the provider record.
        const subData = event.payload.subscription?.entity;
        if (!subData) break;
        const sub = await Subscription.findOne({ providerSubscriptionId: subData.id });
        if (sub && subData.plan_id) {
          // Map Razorpay plan_id back to our PlanId
          const planEntry = (Object.values(PLANS) as any[]).find(
            (p: any) => p.razorpayPlanId && p.razorpayPlanId === subData.plan_id
          ) as any;
          if (planEntry) {
            sub.plan = planEntry.id as PlanId;
            await sub.save();
          }
        }
        break;
      }

      case 'payment.failed': {
        const paymentData = event.payload.payment?.entity;
        if (paymentData) {
          // Idempotent: skip if we already recorded this failed payment
          const existingPayment = await Payment.findOne({ providerPaymentId: paymentData.id });
          if (!existingPayment) {
            const sub = await Subscription.findOne({ providerCustomerId: paymentData.customer_id }).sort({ createdAt: -1 });
            if (sub) {
              // A failed payment does NOT activate the subscription
              await Payment.create({
                userId: sub.userId,
                subscriptionId: sub._id,
                provider: 'RAZORPAY',
                providerPaymentId: paymentData.id,
                amount: paymentData.amount / 100,
                currency: paymentData.currency,
                status: 'FAILED',
                metadata: {
                  id: paymentData.id,
                  order_id: paymentData.order_id,
                  method: paymentData.method,
                  error_code: paymentData.error_code,
                  error_description: paymentData.error_description,
                },
              });
            }
          }
        }
        break;
      }

      default:
        // Ignore unhandled events
        break;
    }

    return res.status(200).json({ received: true });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/subscription/entitlements
 * Returns the full entitlement configuration for the authenticated user.
 */
export async function getEntitlements(req: Request, res: Response, next: NextFunction) {
  try {
    const { userId } = req.user!;
    const entitlements = await EntitlementService.getUserEntitlements(userId);
    return res.status(200).json({ success: true, data: { entitlements } });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/subscription/cancel
 * Schedules cancellation at period end for an ACTIVE Razorpay subscription.
 */
export async function cancelSubscription(req: Request, res: Response, next: NextFunction) {
  try {
    const { userId } = req.user!;
    const sub = await Subscription.findOne({ userId, provider: 'RAZORPAY' });
    if (!sub) {
      return res.status(404).json({ success: false, error: { message: 'Subscription not found.' } });
    }
    if (sub.status !== 'ACTIVE') {
      return res.status(400).json({ success: false, error: { message: 'Only ACTIVE subscriptions can be cancelled.' } });
    }
    if (!sub.providerSubscriptionId) {
      return res.status(400).json({ success: false, error: { message: 'No provider subscription ID stored.' } });
    }
    // Idempotent: if cancellation already scheduled, return success
    if (sub.cancelAtPeriodEnd) {
      return res.status(200).json({ success: true, data: { message: 'Cancellation already scheduled.', cancelAtPeriodEnd: true } });
    }
    const rzp = getRazorpayClient();
    // Razorpay SDK cancels immediately; we mark cancelAtPeriodEnd = true for graceful handling
    // End‑of‑cycle cancellation with proper SDK signature
    await rzp.subscriptions.cancel(sub.providerSubscriptionId!, 1);
    sub.cancelAtPeriodEnd = true;
    await sub.save();
    return res.status(200).json({
      success: true,
      data: { message: 'Subscription cancellation scheduled.', cancelAtPeriodEnd: true },
    });
  } catch (error) {
    return next(error);
  }
}
export async function resumeCancellation(req: Request, res: Response, next: NextFunction) {
  try {
    const { userId } = req.user!;
    const sub = await Subscription.findOne({ userId, provider: 'RAZORPAY' });
    if (!sub) {
      return res.status(404).json({ success: false, error: { message: 'Subscription not found.' } });
    }
    if (!sub.cancelAtPeriodEnd) {
      // No pending cancellation, return success without contacting provider
      return res.status(200).json({ success: true, data: { message: 'No pending cancellation.', cancelAtPeriodEnd: false } });
    }
    const rzp = getRazorpayClient();
    // Ensure provider subscription ID exists
    if (!sub.providerSubscriptionId) {
      return res.status(400).json({ success: false, error: { message: 'No provider subscription ID stored.' } });
    }
    // Attempt to clear pending cancellation via Razorpay (if supported)
    await rzp.subscriptions.cancel(sub.providerSubscriptionId!, 0);
    // If Razorpay succeeds, clear the flag locally
    sub.cancelAtPeriodEnd = false;
    await sub.save();
    return res.status(200).json({ success: true, data: { message: 'Cancellation resumed.', cancelAtPeriodEnd: false } });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/subscription/payments
 * Returns the authenticated user's payment history with pagination.
 * Safe fields only — never exposes Razorpay credentials or signatures.
 */
export async function getPaymentHistory(req: Request, res: Response, next: NextFunction) {
  try {
    const { userId } = req.user!;

    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 20));
    const skip = (page - 1) * limit;

    const [payments, total] = await Promise.all([
      Payment.find({ userId })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .select(PAYMENT_SAFE_FIELDS),
      Payment.countDocuments({ userId }),
    ]);

    return res.status(200).json({
      success: true,
      data: {
        payments,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit) || 1,
        },
      },
    });
  } catch (error) {
    return next(error);
  }
}

const changePlanSchema = z.object({
  plan: z.enum(['DEVELOPER', 'PRO', 'BUILDER']),
});

/**
 * POST /api/subscription/change-plan
 * Schedules a plan change via Razorpay subscriptions.update().
 * The plan does NOT activate locally until confirmed by a subscription.updated webhook.
 */
export async function changePlan(req: Request, res: Response, next: NextFunction) {
  try {
    const { userId } = req.user!;

    const parsed = changePlanSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: { message: 'Invalid plan selected.' } });
    }

    const { plan } = parsed.data;
    // Validate plan exists in our config
    const planConfig = PLANS[plan as PlanId];
    if (!planConfig) {
      return res.status(400).json({ success: false, error: { message: 'Invalid plan selected.' } });
    }

    // Look up the Razorpay plan ID from env at request time (not at module load)
    // so that test env vars and runtime changes are respected.
    const razorpayPlanIdKey = `RAZORPAY_${plan}_PLAN_ID` as keyof NodeJS.ProcessEnv;
    const razorpayPlanId = process.env[razorpayPlanIdKey] || planConfig.razorpayPlanId;
    if (!razorpayPlanId) {
      return res.status(400).json({ success: false, error: { message: 'This plan is currently unavailable for purchase.' } });
    }

    const sub = await Subscription.findOne({ userId, provider: 'RAZORPAY', status: 'ACTIVE' });
    if (!sub) {
      return res.status(400).json({ success: false, error: { message: 'No active Razorpay subscription found. Please subscribe first.' } });
    }
    if (!sub.providerSubscriptionId) {
      return res.status(400).json({ success: false, error: { message: 'No provider subscription ID stored.' } });
    }
    if (sub.plan === plan) {
      return res.status(200).json({ success: true, data: { message: 'Already on this plan.', plan } });
    }

    const rzp = getRazorpayClient();
    // SDK: rzp.subscriptions.update(subscriptionId, { plan_id, ... })
    // This schedules the plan change at next billing cycle on Razorpay's side.
    // The local subscription plan is NOT updated here — it will be updated
    // when the subscription.updated webhook is received.
    await (rzp.subscriptions as any).update(sub.providerSubscriptionId, {
      plan_id: razorpayPlanId,
    });

    return res.status(200).json({
      success: true,
      data: {
        message: 'Plan change scheduled. Your plan will update at the next billing cycle.',
        scheduledPlan: plan,
      },
    });
  } catch (error) {
    return next(error);
  }
}
