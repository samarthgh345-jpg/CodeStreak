import { Types } from 'mongoose';
import { Subscription } from '../models/Subscription';
import { PLANS, PlanId, PlanConfig, PlanFeatures } from '../config/plans';

export class EntitlementService {
  /**
   * Retrieves the active plan ID for a user.
   * Defaults to FREE if no subscription exists or if it's inactive.
   */
  static async getUserPlan(userId: Types.ObjectId | string): Promise<PlanId> {
    const sub = await Subscription.findOne({ userId });
    
    if (!sub || sub.status !== 'ACTIVE') {
      return 'FREE';
    }

    return sub.plan;
  }

  /**
   * Returns the complete configuration for a given plan.
   */
  static getPlanConfig(plan: PlanId): PlanConfig {
    return PLANS[plan] || PLANS['FREE'];
  }

  /**
   * Returns the complete entitlement configuration for a user.
   */
  static async getUserEntitlements(userId: Types.ObjectId | string): Promise<PlanConfig> {
    const planId = await this.getUserPlan(userId);
    return this.getPlanConfig(planId);
  }

  /**
   * Checks if a user has access to a specific boolean feature.
   */
  static async canUseFeature(userId: Types.ObjectId | string, feature: keyof PlanFeatures): Promise<boolean> {
    const config = await this.getUserEntitlements(userId);
    return !!config.features[feature];
  }

  /**
   * Gets the maximum number of integration sources the user can connect.
   */
  static async getSourceLimit(userId: Types.ObjectId | string): Promise<number> {
    const config = await this.getUserEntitlements(userId);
    return config.sourceLimit;
  }

  /**
   * Checks if a user is allowed to connect another source.
   */
  static async canConnectSource(userId: Types.ObjectId | string, currentSourceCount: number): Promise<boolean> {
    const limit = await this.getSourceLimit(userId);
    return currentSourceCount < limit;
  }

  /**
   * Gets the maximum number of days of history the user can access.
   * Returns null if unlimited.
   */
  static async getHistoryDays(userId: Types.ObjectId | string): Promise<number | null> {
    const config = await this.getUserEntitlements(userId);
    return config.historyDays;
  }

  /**
   * Helper to check if a user has unlimited history.
   */
  static async hasUnlimitedHistory(userId: Types.ObjectId | string): Promise<boolean> {
    const days = await this.getHistoryDays(userId);
    return days === null;
  }
}
