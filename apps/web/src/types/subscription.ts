export type PlanId = 'FREE' | 'DEVELOPER' | 'PRO' | 'BUILDER';
export type SubscriptionStatus = 'ACTIVE' | 'TRIALING' | 'PAST_DUE' | 'CANCELLED' | 'HALTED' | 'COMPLETED';

export interface Entitlements {
  sourceLimit: number;
  historyDays: number | null;
  advancedAnalytics: boolean;
  advancedInsights: boolean;
  csvExport: boolean;
  jsonExport: boolean;
  customStreakGoals: boolean;
  customIntegrations: boolean;
  apiWebhooks: boolean;
  prioritySync: boolean;
}

export interface Plan {
  id: PlanId;
  name: string;
  price: number;
  currency: string;
}

export interface PlanConfig extends Plan {
  sourceLimit: number;
  historyDays: number | null;
  features: Entitlements;
}

export interface Subscription {
  plan: Plan;
  status: SubscriptionStatus;
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  entitlements: Entitlements;
}
