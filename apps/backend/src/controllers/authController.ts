import { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { User } from '../models/User';
import { registerSchema, loginSchema, googleLoginSchema, preferencesSchema, changePasswordSchema, profileSchema } from '../validators/authValidator';
import { signToken } from '../utils/jwt';
import { OAuth2Client } from 'google-auth-library';

const googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

// ─── Register ─────────────────────────────────────────────────────────────────

/**
 * POST /api/auth/register
 *
 * Creates a new user account.
 *
 * - Validates the request body with Zod.
 * - Checks for duplicate email before attempting to create.
 * - Delegates password hashing entirely to the User model's pre-save hook.
 * - Never hashes passwords manually in this controller.
 * - Never returns the password or its hash in the response.
 */
export async function register(req: Request, res: Response, next: NextFunction) {
  try {
    // 1. Validate input — rejects missing/invalid fields immediately.
    const validated = registerSchema.parse(req.body);

    // 2. Check for duplicate email.
    //    Use the normalised email (already lowercased by Zod) to be consistent
    //    with the User model's `lowercase: true` field option.
    const existing = await User.findOne({ email: validated.email });
    if (existing) {
      return res.status(409).json({
        success: false,
        error: {
          message: 'An account with that email already exists',
        },
      });
    }

    // 3. Create the user.
    //    The pre-save hook on the User model automatically bcrypt-hashes the
    //    password before it touches the database. This controller never calls
    //    bcrypt directly.
    const user = await User.create({
      email: validated.email,
      password: validated.password,
      displayName: validated.displayName,
    });

    // 4. Return safe user data only.
    //    The toJSON transform on the User schema strips the password hash, so
    //    calling user.toJSON() (or letting Express serialise the document) is
    //    already safe. We build a minimal projection to be explicit.
    return res.status(201).json({
      success: true,
      data: {
        user: {
          id: user._id,
          email: user.email,
          displayName: user.displayName ?? null,
          profileImageUrl: user.profileImageUrl ?? null,
          createdAt: user.createdAt,
        },
      },
    });
  } catch (error) {
    if (error instanceof ZodError) {
      return res.status(400).json({
        success: false,
        error: {
          message: 'Validation error',
          details: error.errors,
        },
      });
    }
    return next(error);
  }
}

// ─── Login ───────────────────────────────────────────────────────────────────

/**
 * POST /api/auth/login
 *
 * Authenticates an existing user and returns a signed JWT.
 *
 * - Validates request body with Zod.
 * - Normalises email to match the stored value.
 * - Fetches the User document with the password hash explicitly included
 *   (password field uses `select: false` so it must be opted in here).
 * - Delegates comparison to user.comparePassword() — never touches bcrypt directly.
 * - Returns the SAME generic error for both wrong email AND wrong password
 *   so that the caller cannot determine which credential was incorrect.
 * - Never returns the password or its hash.
 */
export async function login(req: Request, res: Response, next: NextFunction) {
  try {
    // 1. Validate and normalise input.
    const validated = loginSchema.parse(req.body);

    // 2. Look up the user; explicitly include the password hash for comparison.
    //    password field is select:false by default, so .select('+password') is required.
    const user = await User.findOne({ email: validated.email }).select('+password');

    // 3. Use the same generic message whether the email doesn't exist or the
    //    password is wrong — prevents email enumeration.
    const INVALID_CREDENTIALS = 'Invalid email or password';

    if (!user) {
      return res.status(401).json({
        success: false,
        error: { message: INVALID_CREDENTIALS },
      });
    }

    // 4. Delegate to the model's comparePassword — controller never calls bcrypt.
    const passwordValid = await user.comparePassword(validated.password);
    if (!passwordValid) {
      return res.status(401).json({
        success: false,
        error: { message: INVALID_CREDENTIALS },
      });
    }

    // 5. Credentials are correct — sign a JWT.
    const token = signToken({
      userId: user._id.toString(),
      email: user.email,
    });

    // 6. Return the token and safe user fields only.
    return res.status(200).json({
      success: true,
      data: {
        token,
        user: {
          id: user._id,
          email: user.email,
          displayName: user.displayName ?? null,
          profileImageUrl: user.profileImageUrl ?? null,
          authProvider: user.authProvider,
          googleId: user.googleId ?? null,
          preferences: user.preferences || {
            strictStreakMode: false,
            idleTimeoutMinutes: 5,
            enableTracking: true,
            autoSync: true,
          },
        },
      },
    });
  } catch (error) {
    if (error instanceof ZodError) {
      return res.status(400).json({
        success: false,
        error: {
          message: 'Validation error',
          details: error.errors,
        },
      });
    }
    return next(error);
  }
}

// ─── Me ───────────────────────────────────────────────────────────────────────

/**
 * GET /api/auth/me
 *
 * Returns the currently authenticated user's profile.
 *
 * This route requires `requireAuth` middleware, which validates the JWT and
 * attaches `req.user = { userId, email }` before this handler runs.
 *
 * - Uses `req.user.userId` (from the verified JWT) to fetch the live database
 *   record by `_id` — the JWT email is intentionally NOT used as a profile source
 *   so that a changed email is always reflected correctly.
 * - Password is never selected (select:false on the schema field).
 * - If the user no longer exists (e.g. deleted after the token was issued),
 *   returns 404 so the client knows to re-authenticate.
 */
export async function me(req: Request, res: Response, next: NextFunction) {
  try {
    // req.user is guaranteed non-null here because requireAuth ran first.
    // The non-null assertion is safe; TypeScript knows user is optional on
    // Request, but it will always be present on this protected route.
    const { userId } = req.user!;

    // Fetch fresh data from the database — never return stale JWT claims.
    // password is excluded by default (select:false) so no .select() needed.
    const user = await User.findById(userId);

    if (!user) {
      return res.status(404).json({
        success: false,
        error: {
          message: 'User not found',
        },
      });
    }

    return res.status(200).json({
      success: true,
      data: {
        user: {
          id: user._id,
          email: user.email,
          displayName: user.displayName ?? null,
          profileImageUrl: user.profileImageUrl ?? null,
          authProvider: user.authProvider,
          googleId: user.googleId ?? null,
          preferences: user.preferences || {
            strictStreakMode: false,
            idleTimeoutMinutes: 5,
            enableTracking: true,
            autoSync: true,
          },
          createdAt: user.createdAt,
          updatedAt: user.updatedAt,
        },
      },
    });
  } catch (error) {
    return next(error);
  }
}

// ─── Google Login ─────────────────────────────────────────────────────────────

export async function googleLogin(req: Request, res: Response, next: NextFunction) {
  try {
    const validated = googleLoginSchema.parse(req.body);

    const ticket = await googleClient.verifyIdToken({
      idToken: validated.credential,
      audience: process.env.GOOGLE_CLIENT_ID,
    });

    const payload = ticket.getPayload();
    if (!payload || !payload.email || !payload.email_verified || !payload.sub) {
      return res.status(401).json({
        success: false,
        error: { message: 'Invalid or unverified Google token' },
      });
    }

    const { email, name, sub: googleId } = payload;
    const normalizedEmail = email.toLowerCase().trim();

    let user = await User.findOne({ googleId });

    if (!user) {
      user = await User.findOne({ email: normalizedEmail });

      if (user) {
        if (user.authProvider === 'local') {
          return res.status(409).json({
            success: false,
            error: {
              message: 'An account with this email already exists. Please sign in with your password first, then use account linking.',
            },
          });
        }

        user.googleId = googleId;
        user.authProvider = 'both';
        await user.save();
      } else {
        user = await User.create({
          email: normalizedEmail,
          displayName: name || 'Google User',
          googleId,
          authProvider: 'google',
        });
      }
    }

    const token = signToken({
      userId: user._id.toString(),
      email: user.email,
    });

    return res.status(200).json({
      success: true,
      data: {
        token,
        user: {
          id: user._id,
          email: user.email,
          displayName: user.displayName ?? null,
          profileImageUrl: user.profileImageUrl ?? null,
          authProvider: user.authProvider,
          googleId: user.googleId ?? null,
          preferences: user.preferences || {
            strictStreakMode: false,
            idleTimeoutMinutes: 5,
            enableTracking: true,
            autoSync: true,
          },
        },
      },
    });
  } catch (error) {
    if (error instanceof ZodError) {
      return res.status(400).json({
        success: false,
        error: {
          message: 'Validation error',
          details: error.errors,
        },
      });
    }

    if (error instanceof Error && error.message.includes('Token used too late')) {
      return res.status(401).json({
        success: false,
        error: { message: 'Google token expired' },
      });
    }

    if (error instanceof Error && (
      error.message.includes('Wrong number of segments') ||
      error.message.includes('Invalid token') ||
      error.message.includes('audience') ||
      error.message.includes('issuer') ||
      error.message.includes('signature')
    )) {
      return res.status(401).json({
        success: false,
        error: { message: 'Invalid Google token signature or claims' },
      });
    }

    if (error && typeof (error as any).message === 'string' && (error as any).message.toLowerCase().includes('token')) {
      return res.status(401).json({
        success: false,
        error: { message: 'Invalid Google token' },
      });
    }

    return next(error);
  }
}

// ─── Google Account Linking ───────────────────────────────────────────────────

export async function googleLink(req: Request, res: Response, next: NextFunction) {
  try {
    const { userId } = req.user!;
    const validated = googleLoginSchema.parse(req.body);

    const ticket = await googleClient.verifyIdToken({
      idToken: validated.credential,
      audience: process.env.GOOGLE_CLIENT_ID,
    });

    const payload = ticket.getPayload();
    if (!payload || !payload.email || !payload.email_verified || !payload.sub) {
      return res.status(401).json({
        success: false,
        error: { message: 'Invalid or unverified Google token' },
      });
    }

    const { email, sub: googleId } = payload;
    const normalizedEmail = email.toLowerCase().trim();

    // 1. Check if google account is already linked to another user
    const existingGoogleUser = await User.findOne({ googleId });
    if (existingGoogleUser && existingGoogleUser._id.toString() !== userId) {
      return res.status(409).json({
        success: false,
        error: { message: 'Google account is already linked to another CodeStreak account.' },
      });
    }

    const currentUser = await User.findById(userId);
    if (!currentUser) {
      return res.status(404).json({
        success: false,
        error: { message: 'User not found' },
      });
    }

    // 2. Check if already linked
    if (currentUser.googleId === googleId) {
      return res.status(200).json({
        success: true,
        data: {
          user: {
            id: currentUser._id,
            email: currentUser.email,
            displayName: currentUser.displayName ?? null,
            profileImageUrl: currentUser.profileImageUrl ?? null,
            authProvider: currentUser.authProvider,
            googleId: currentUser.googleId ?? null,
            preferences: currentUser.preferences || {
              strictStreakMode: false,
              idleTimeoutMinutes: 5,
              enableTracking: true,
              autoSync: true,
            },
          },
        },
      });
    }

    // 3. Check if emails match
    if (currentUser.email !== normalizedEmail) {
      return res.status(409).json({
        success: false,
        error: { message: 'The Google account email does not match your CodeStreak account.' },
      });
    }

    // 4. Update the user
    currentUser.googleId = googleId;
    currentUser.authProvider = currentUser.authProvider === 'local' ? 'both' : currentUser.authProvider;
    await currentUser.save();

    return res.status(200).json({
      success: true,
      data: {
        user: {
          id: currentUser._id,
          email: currentUser.email,
          displayName: currentUser.displayName ?? null,
          profileImageUrl: currentUser.profileImageUrl ?? null,
          authProvider: currentUser.authProvider,
          googleId: currentUser.googleId ?? null,
          preferences: currentUser.preferences || {
            strictStreakMode: false,
            idleTimeoutMinutes: 5,
            enableTracking: true,
            autoSync: true,
          },
        },
      },
    });

  } catch (error) {
    if (error instanceof ZodError) {
      return res.status(400).json({
        success: false,
        error: {
          message: 'Validation error',
          details: error.errors,
        },
      });
    }

    if (error instanceof Error && error.message.includes('Token used too late')) {
      return res.status(401).json({
        success: false,
        error: { message: 'Google token expired' },
      });
    }

    if (error instanceof Error && (
      error.message.includes('Wrong number of segments') ||
      error.message.includes('Invalid token') ||
      error.message.includes('audience') ||
      error.message.includes('issuer') ||
      error.message.includes('signature')
    )) {
      return res.status(401).json({
        success: false,
        error: { message: 'Invalid Google token signature or claims' },
      });
    }

    if (error && typeof (error as any).message === 'string' && (error as any).message.toLowerCase().includes('token')) {
      return res.status(401).json({
        success: false,
        error: { message: 'Invalid Google token' },
      });
    }

    return next(error);
  }
}

// ─── Preferences ─────────────────────────────────────────────────────────────

export async function getPreferences(req: Request, res: Response, next: NextFunction) {
  try {
    const { userId } = req.user!;
    const user = await User.findById(userId);

    if (!user) {
      return res.status(404).json({ success: false, error: { message: 'User not found' } });
    }

    const defaultPreferences = {
      strictStreakMode: false,
      idleTimeoutMinutes: 5,
      enableTracking: true,
      autoSync: true,
    };

    return res.status(200).json({
      success: true,
      data: {
        preferences: user.preferences || defaultPreferences,
      },
    });
  } catch (error) {
    return next(error);
  }
}

export async function updatePreferences(req: Request, res: Response, next: NextFunction) {
  try {
    const { userId } = req.user!;
    const validated = preferencesSchema.parse(req.body);

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ success: false, error: { message: 'User not found' } });
    }

    const currentPreferences = user.preferences || {
      strictStreakMode: false,
      idleTimeoutMinutes: 5,
      enableTracking: true,
      autoSync: true,
    };

    const newPreferences = {
      ...currentPreferences,
      ...validated,
    };

    user.preferences = newPreferences;
    await user.save();

    return res.status(200).json({
      success: true,
      data: {
        preferences: user.preferences,
      },
    });
  } catch (error) {
    if (error instanceof ZodError) {
      return res.status(400).json({
        success: false,
        error: {
          message: 'Validation error',
          details: error.errors,
        },
      });
    }
    return next(error);
  }
}

// ─── Change Password ─────────────────────────────────────────────────────────

export async function changePassword(req: Request, res: Response, next: NextFunction) {
  try {
    const { userId } = req.user!;
    const validated = changePasswordSchema.parse(req.body);

    const user = await User.findById(userId).select('+password');
    if (!user) {
      return res.status(404).json({ success: false, error: { message: 'User not found' } });
    }

    if (user.authProvider === 'google' && !user.password) {
      return res.status(400).json({
        success: false,
        error: { message: 'Your account is linked via Google and does not have a password.' },
      });
    }

    const passwordValid = await user.comparePassword(validated.currentPassword);
    if (!passwordValid) {
      return res.status(401).json({
        success: false,
        error: { message: 'Current password is incorrect.' },
      });
    }

    user.password = validated.newPassword;
    await user.save(); // Relies on the existing pre-save hook to hash the password

    return res.status(200).json({
      success: true,
      data: {
        message: 'Password changed successfully',
      },
    });
  } catch (error) {
    if (error instanceof ZodError) {
      return res.status(400).json({
        success: false,
        error: {
          message: 'Validation error',
          details: error.errors,
        },
      });
    }
    return next(error);
  }
}

// ─── Profile Update ──────────────────────────────────────────────────────────

export async function updateProfile(req: Request, res: Response, next: NextFunction) {
  try {
    const { userId } = req.user!;
    const validated = profileSchema.parse(req.body);

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ success: false, error: { message: 'User not found' } });
    }

    if (validated.profileImageUrl !== undefined) {
      user.profileImageUrl = validated.profileImageUrl === null ? undefined : validated.profileImageUrl;
    }

    await user.save();

    return res.status(200).json({
      success: true,
      data: {
        user: {
          id: user._id,
          email: user.email,
          displayName: user.displayName ?? null,
          profileImageUrl: user.profileImageUrl ?? null,
          authProvider: user.authProvider,
          googleId: user.googleId ?? null,
          preferences: user.preferences || {
            strictStreakMode: false,
            idleTimeoutMinutes: 5,
            enableTracking: true,
            autoSync: true,
          },
        },
      },
    });
  } catch (error) {
    if (error instanceof ZodError) {
      return res.status(400).json({
        success: false,
        error: {
          message: 'Validation error',
          details: error.errors,
        },
      });
    }
    return next(error);
  }
}
