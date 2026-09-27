import { Schema, model, Document, Types } from 'mongoose';

export enum IntegrationProvider {
  GITHUB = 'GITHUB',
  LEETCODE = 'LEETCODE',
}

export interface IIntegration extends Document {
  userId: Types.ObjectId;
  provider: IntegrationProvider | string;
  providerUserId: string; // e.g. GitHub user ID
  username: string;
  accessToken: string; // Sensitive, should not be exposed
  refreshToken?: string;
  scopes: string[];
  connectedAt: Date;
  lastSyncedAt?: Date;
}

const integrationSchema = new Schema<IIntegration>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    provider: {
      type: String,
      required: true,
      index: true,
    },
    providerUserId: {
      type: String,
      required: true,
    },
    username: {
      type: String,
      required: true,
    },
    accessToken: {
      type: String,
      required: function(this: IIntegration) {
        return this.provider !== 'LEETCODE' && this.provider !== IntegrationProvider.LEETCODE;
      },
      select: false, // Protected by default
    },
    refreshToken: {
      type: String,
      select: false, // Protected by default
    },
    scopes: {
      type: [String],
      default: [],
    },
    connectedAt: {
      type: Date,
      default: Date.now,
    },
    lastSyncedAt: {
      type: Date,
    },
  },
  {
    timestamps: false,
  }
);

// One provider per user
integrationSchema.index({ userId: 1, provider: 1 }, { unique: true });

export const Integration = model<IIntegration>('Integration', integrationSchema);
