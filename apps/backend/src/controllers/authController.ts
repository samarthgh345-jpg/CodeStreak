import { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { User } from '../models/User';
import { registerSchema, loginSchema } from '../validators/authValidator';
import { signToken } from '../utils/jwt';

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
          createdAt: user.createdAt,
          updatedAt: user.updatedAt,
        },
      },
    });
  } catch (error) {
    return next(error);
  }
}
