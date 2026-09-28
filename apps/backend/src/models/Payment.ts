import { Schema, model, Document, Types } from 'mongoose';

export type PaymentStatus = 'PENDING' | 'SUCCESS' | 'FAILED' | 'REFUNDED';
export type PaymentProvider = 'NONE' | 'RAZORPAY';

export interface IPayment extends Document {
  userId: Types.ObjectId;
  subscriptionId?: Types.ObjectId;
  provider: PaymentProvider;
  providerPaymentId?: string;
  amount: number;
  currency: string;
  status: PaymentStatus;
  paidAt?: Date;
  metadata?: Record<string, any>;
  createdAt: Date;
  updatedAt: Date;
}

const paymentSchema = new Schema<IPayment>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    subscriptionId: { type: Schema.Types.ObjectId, ref: 'Subscription' },
    provider: {
      type: String,
      enum: ['NONE', 'RAZORPAY'],
      required: true,
    },
    providerPaymentId: { type: String, sparse: true },
    amount: { type: Number, required: true },
    currency: { type: String, required: true, default: 'INR' },
    status: {
      type: String,
      enum: ['PENDING', 'SUCCESS', 'FAILED', 'REFUNDED'],
      required: true,
      default: 'PENDING',
    },
    paidAt: { type: Date },
    metadata: { type: Schema.Types.Mixed },
  },
  {
    timestamps: true,
    toJSON: {
      versionKey: false,
    },
  }
);

export const Payment = model<IPayment>('Payment', paymentSchema);
