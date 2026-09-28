import { Schema, model, Document, Types } from 'mongoose';
import { PlanId } from '../config/plans';

export type SubscriptionStatus =
  | 'ACTIVE'
  | 'TRIALING'
  | 'PAST_DUE'
  | 'CANCELLED'
  | 'HALTED'
  | 'COMPLETED';

export type SubscriptionProvider = 'NONE' | 'RAZORPAY';

export interface ISubscription extends Document {
  userId: Types.ObjectId;
  plan: PlanId;
  status: SubscriptionStatus;
  provider: SubscriptionProvider;
  providerCustomerId?: string;
  providerSubscriptionId?: string;
  currentPeriodStart?: Date;
  currentPeriodEnd?: Date;
  cancelAtPeriodEnd: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const subscriptionSchema = new Schema<ISubscription>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    plan: {
      type: String,
      enum: ['FREE', 'DEVELOPER', 'PRO', 'BUILDER'],
      required: true,
      default: 'FREE',
    },
    status: {
      type: String,
      enum: ['ACTIVE', 'TRIALING', 'PAST_DUE', 'CANCELLED', 'HALTED', 'COMPLETED'],
      required: true,
      default: 'ACTIVE',
    },
    provider: {
      type: String,
      enum: ['NONE', 'RAZORPAY'],
      required: true,
      default: 'NONE',
    },
    providerCustomerId: { type: String, sparse: true },
    providerSubscriptionId: { type: String, sparse: true },
    currentPeriodStart: { type: Date },
    currentPeriodEnd: { type: Date },
    cancelAtPeriodEnd: { type: Boolean, default: false },
  },
  {
    timestamps: true,
    toJSON: {
      versionKey: false,
    },
  }
);

export const Subscription = model<ISubscription>('Subscription', subscriptionSchema);
