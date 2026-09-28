import { Schema, model, Document } from 'mongoose';
import bcrypt from 'bcrypt';

const BCRYPT_WORK_FACTOR = 12;
const DISPLAY_NAME_MAX_LENGTH = 100;

// ─── Interface ───────────────────────────────────────────────────────────────

export interface IUser extends Document {
  email: string;
  /**
   * Stored as a bcrypt hash. Never plaintext.
   * `select: false` means this field is excluded from query results
   * unless explicitly requested with `.select('+password')`.
   */
  password?: string;
  displayName?: string;
  profileImageUrl?: string;
  googleId?: string;
  authProvider: 'local' | 'google' | 'both';
  preferences: {
    strictStreakMode: boolean;
    idleTimeoutMinutes: 5 | 10 | 15;
    enableTracking: boolean;
    autoSync: boolean;
    theme: 'system' | 'light' | 'dark';
  };
  createdAt: Date;
  updatedAt: Date;

  /**
   * Compare a plaintext candidate password against the stored bcrypt hash.
   * Returns true if they match, false otherwise.
   * The controller does not need to know about bcrypt — it calls this method.
   */
  comparePassword(candidate: string): Promise<boolean>;
}

// ─── Schema ──────────────────────────────────────────────────────────────────

const userSchema = new Schema<IUser>(
  {
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Email must be a valid email address'],
    },

    password: {
      type: String,
      required: [
        function (this: any) {
          return this.authProvider === 'local' || this.authProvider === 'both';
        },
        'Password is required for local accounts',
      ],
      minlength: [8, 'Password must be at least 8 characters'],
      // Excluded from all query results by default.
      // Use .select('+password') when the hash is needed (e.g. login).
      select: false,
    },

    displayName: {
      type: String,
      trim: true,
      maxlength: [DISPLAY_NAME_MAX_LENGTH, `Display name must be ${DISPLAY_NAME_MAX_LENGTH} characters or fewer`],
    },

    profileImageUrl: {
      type: String,
      trim: true,
      maxlength: [2048, 'URL cannot exceed 2048 characters'],
    },

    googleId: {
      type: String,
      unique: true,
      sparse: true,
    },

    authProvider: {
      type: String,
      enum: ['local', 'google', 'both'],
      default: 'local',
    },

    preferences: {
      strictStreakMode: { type: Boolean, default: false },
      idleTimeoutMinutes: { type: Number, enum: [5, 10, 15], default: 5 },
      enableTracking: { type: Boolean, default: true },
      autoSync: { type: Boolean, default: true },
      theme: { type: String, enum: ['system', 'light', 'dark'], default: 'system' },
    },
  },
  {
    // Adds createdAt and updatedAt automatically.
    timestamps: true,

    // Strip __v from all JSON output.
    toJSON: {
      versionKey: false,
      transform(_doc, ret) {
        // Ensure password hash is never present in serialised output,
        // even if it was explicitly selected by a query.
        // Cast to any is required because TypeScript strict mode prevents
        // deleting a non-optional typed property directly.
        delete (ret as any).password;
        return ret;
      },
    },
  }
);

// ─── Pre-save Hook: Password Hashing ─────────────────────────────────────────

/**
 * Hashes the password before saving.
 *
 * Only runs when the `password` field has been modified (new users, or explicit
 * password changes). Skips hashing on unrelated saves so an already-hashed
 * password is never double-hashed.
 */
userSchema.pre('save', async function (next) {
  // `this` refers to the User document being saved.
  if (!this.isModified('password') || !this.password) {
    return next();
  }

  try {
    this.password = await bcrypt.hash(this.password, BCRYPT_WORK_FACTOR);
    next();
  } catch (err) {
    next(err as Error);
  }
});

// ─── Instance Methods ─────────────────────────────────────────────────────────

/**
 * Compare a plaintext password against the stored bcrypt hash.
 *
 * Usage:
 *   const user = await User.findOne({ email }).select('+password');
 *   const ok = await user.comparePassword(plaintextPassword);
 */
userSchema.methods.comparePassword = async function (
  candidate: string
): Promise<boolean> {
  if (!this.password) return false;
  return bcrypt.compare(candidate, this.password);
};

// ─── Model ───────────────────────────────────────────────────────────────────

export const User = model<IUser>('User', userSchema);
