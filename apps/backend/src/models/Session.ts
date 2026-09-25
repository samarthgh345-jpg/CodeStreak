import { Schema, model, Document } from 'mongoose';

export interface ISession extends Document {
  sessionId: string;
  userId?: Schema.Types.ObjectId;
  startTime: Date;
  endTime: Date;
  durationSeconds: number;
  projectName?: string;
  workspaceName?: string;
  language?: string;
  languages?: string[];
  createdAt: Date;
}

const sessionSchema = new Schema<ISession>(
  {
    sessionId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: false,
      index: true,
    },
    startTime: {
      type: Date,
      required: true,
      index: true,
    },
    endTime: {
      type: Date,
      required: true,
    },
    durationSeconds: {
      type: Number,
      required: true,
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
    languages: {
      type: [String],
      default: [],
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
);

export const Session = model<ISession>('Session', sessionSchema);
