import jwt from 'jsonwebtoken';

// ─── Types ────────────────────────────────────────────────────────────────────

/** The fields encoded inside every CodeStreak JWT. */
export interface JwtPayload {
  userId: string;
  email: string;
}

/** What `verifyToken` returns — the payload plus standard JWT claims. */
export interface VerifiedToken extends JwtPayload {
  iat: number;
  exp: number;
}

// ─── Config helpers ───────────────────────────────────────────────────────────

/**
 * Returns the JWT_SECRET from the environment.
 * Throws if it is absent or empty so misconfiguration fails loudly at startup
 * rather than silently producing unsigned tokens.
 */
function getSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.trim() === '') {
    throw new Error(
      '[JWT] JWT_SECRET is not set. Add it to your .env file. ' +
        'Generate one with: openssl rand -hex 32'
    );
  }
  return secret;
}

/**
 * Returns the JWT_EXPIRES_IN from the environment, defaulting to '7d'.
 * Accepts any value accepted by jsonwebtoken (e.g. '7d', '1h', '3600').
 */
function getExpiresIn(): string {
  return process.env.JWT_EXPIRES_IN || '7d';
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Sign a JWT for the given user.
 *
 * The token contains only `userId` and `email` — no roles, no sensitive data.
 *
 * @param payload  The user identity to embed.
 * @returns        A signed JWT string.
 */
export function signToken(payload: JwtPayload): string {
  const secret = getSecret();
  const expiresIn = getExpiresIn();

  return jwt.sign(
    { userId: payload.userId, email: payload.email },
    secret,
    { expiresIn } as jwt.SignOptions
  );
}

/**
 * Verify a JWT and return the decoded payload.
 *
 * Throws if the token is:
 * - invalid (bad signature, malformed)
 * - expired
 * - missing required payload fields (`userId`, `email`)
 *
 * Callers do not need to know about jsonwebtoken internals.
 *
 * @param token  The raw JWT string from the Authorization header.
 * @returns      The verified payload with `userId` and `email`.
 */
export function verifyToken(token: string): VerifiedToken {
  const secret = getSecret();

  // jwt.verify throws JsonWebTokenError, TokenExpiredError, or NotBeforeError
  // on invalid/expired tokens — callers (e.g. authMiddleware) catch those.
  const decoded = jwt.verify(token, secret) as Record<string, unknown>;

  // Validate the shape: both fields must be non-empty strings.
  if (
    typeof decoded.userId !== 'string' || decoded.userId.trim() === '' ||
    typeof decoded.email  !== 'string' || decoded.email.trim()  === ''
  ) {
    throw new jwt.JsonWebTokenError(
      'Token payload is malformed: missing userId or email'
    );
  }

  return {
    userId: decoded.userId,
    email:  decoded.email,
    iat:    decoded.iat as number,
    exp:    decoded.exp as number,
  };
}
