import { Schema, model, Document, Types } from 'mongoose';

export enum ActivitySourceType {
  VS_CODE = 'VS_CODE',
  GITHUB = 'GITHUB',
  LEETCODE = 'LEETCODE',
}

export enum ActivityType {
  CODING_SESSION = 'CODING_SESSION',
  COMMIT = 'COMMIT',
  PROBLEM_SOLVED = 'PROBLEM_SOLVED',
}

export interface ICodingActivity extends Document {
  userId: Types.ObjectId;
  source: ActivitySourceType | string;
  activityType: ActivityType | string;
  startedAt: Date;
  endedAt: Date;
  durationSeconds?: number;
  projectName?: string;
  workspaceName?: string;
  language?: string;
  title?: string;
  metadata?: Record<string, any>;
  sourceActivityId: string;
  createdAt: Date;
}

const codingActivitySchema = new Schema<ICodingActivity>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    source: {
      type: String,
      required: true,
      index: true,
    },
    activityType: {
      type: String,
      required: true,
    },
    startedAt: {
      type: Date,
      required: true,
      index: true,
    },
    endedAt: {
      type: Date,
      required: true,
    },
    durationSeconds: {
      type: Number,
      min: 0,
    },
    projectName: {
      type: String,
      trim: true,
    },
    workspaceName: {
      type: String,
      trim: true,
    },
    language: {
      type: String,
      trim: true,
    },
    title: {
      type: String,
      trim: true,
    },
    metadata: {
      type: Schema.Types.Mixed,
      default: {},
    },
    sourceActivityId: {
      type: String,
      required: true,
      trim: true,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
);

// Idempotency constraint: A specific source activity can only be imported once per user
codingActivitySchema.index({ userId: 1, source: 1, sourceActivityId: 1 }, { unique: true });

export const CodingActivity = model<ICodingActivity>('CodingActivity', codingActivitySchema);
