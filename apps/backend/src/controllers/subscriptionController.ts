import { Request, Response, NextFunction } from 'express';
import { EntitlementService } from '../services/entitlementService';
import { PLANS } from '../config/plans';
import { Subscription } from '../models/Subscription';

export async function getSubscription(req: Request, res: Response, next: NextFunction) {
  try {
    const { userId } = req.user!;
    
    let sub = await Subscription.findOne({ userId });
    
    // If no subscription exists, we treat them as FREE dynamically.
    const planId = sub && sub.status === 'ACTIVE' ? sub.plan : 'FREE';
    const config = EntitlementService.getPlanConfig(planId);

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
          currentPeriodStart: sub?.currentPeriodStart ?? null,
          currentPeriodEnd: sub?.currentPeriodEnd ?? null,
          cancelAtPeriodEnd: sub?.cancelAtPeriodEnd ?? false,
          entitlements: {
            sourceLimit: config.sourceLimit,
            historyDays: config.historyDays,
            ...config.features,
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
