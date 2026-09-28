export type PlanId = 'FREE' | 'DEVELOPER' | 'PRO' | 'BUILDER';

export interface PlanFeatures {
  advancedAnalytics: boolean;
  advancedInsights: boolean;
  csvExport: boolean;
  jsonExport: boolean;
  customStreakGoals: boolean;
  customIntegrations: boolean;
  apiWebhooks: boolean;
  prioritySync: boolean;
}

export interface PlanConfig {
  id: PlanId;
  name: string;
  price: number;
  currency: string;
  sourceLimit: number;
  historyDays: number | null; // null means unlimited
  features: PlanFeatures;
  razorpayPlanId?: string | null;
}

export const PLANS: Record<PlanId, PlanConfig> = {
  FREE: {
    id: 'FREE',
    name: 'Free',
    price: 0,
    currency: 'INR',
    sourceLimit: 2,
    historyDays: 30,
    features: {
      advancedAnalytics: false,
      advancedInsights: false,
      csvExport: false,
      jsonExport: false,
      customStreakGoals: false,
      customIntegrations: false,
      apiWebhooks: false,
      prioritySync: false,
    },
    razorpayPlanId: null,
  },
  DEVELOPER: {
    id: 'DEVELOPER',
    name: 'Developer',
    price: 99,
    currency: 'INR',
    sourceLimit: 3,
    historyDays: 365,
    features: {
      advancedAnalytics: true,
      advancedInsights: false,
      csvExport: true,
      jsonExport: false,
      customStreakGoals: true,
      customIntegrations: false,
      apiWebhooks: false,
      prioritySync: false,
    },
    razorpayPlanId: process.env.RAZORPAY_DEVELOPER_PLAN_ID,
  },
  PRO: {
    id: 'PRO',
    name: 'Pro',
    price: 249,
    currency: 'INR',
    sourceLimit: 5,
    historyDays: null,
    features: {
      advancedAnalytics: true,
      advancedInsights: true,
      csvExport: true,
      jsonExport: true,
      customStreakGoals: true,
      customIntegrations: false,
      apiWebhooks: false,
      prioritySync: false,
    },
    razorpayPlanId: process.env.RAZORPAY_PRO_PLAN_ID,
  },
  BUILDER: {
    id: 'BUILDER',
    name: 'Builder',
    price: 399,
    currency: 'INR',
    sourceLimit: 8,
    historyDays: null,
    features: {
      advancedAnalytics: true,
      advancedInsights: true,
      csvExport: true,
      jsonExport: true,
      customStreakGoals: true,
      customIntegrations: true,
      apiWebhooks: true,
      prioritySync: true,
    },
    razorpayPlanId: process.env.RAZORPAY_BUILDER_PLAN_ID,
  },
};
