import { Request, Response, NextFunction } from 'express';
import { verifyToken } from '../utils/jwt';

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Consistent 401 response that matches the project's error envelope. */
function unauthorized(res: Response, message = 'Authentication required'): Response {
  return res.status(401).json({
    success: false,
    error: { message },
  });
}

// ─── Middleware ───────────────────────────────────────────────────────────────

/**
 * Express middleware that enforces JWT authentication.
 *
 * Expected header format:
 *   Authorization: Bearer <token>
 *
 * On success:
 *   - Calls next() so the next handler runs.
 *   - Attaches `req.user = { userId, email }` for downstream controllers.
 *
 * On any failure (missing header, bad scheme, malformed/tampered/expired JWT):
 *   - Returns 401 with { success: false, error: { message } }.
 *   - Does NOT expose JWT internals, the secret, stack traces, or whether the
 *     token was expired vs malformed — all failures look identical to the client.
 */
export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;

  // 1. Header must be present.
  if (!authHeader) {
    unauthorized(res);
    return;
  }

  // 2. Header must use the Bearer scheme.
  //    Split on the first space only so a multi-word token still parses.
  const parts = authHeader.split(' ');
  if (parts.length !== 2 || parts[0].toLowerCase() !== 'bearer') {
    unauthorized(res);
    return;
  }

  const token = parts[1].trim();

  // 3. Token string must not be empty after extraction.
  if (!token) {
    unauthorized(res);
    return;
  }

  // 4. Verify the token using the shared utility.
  //    verifyToken() throws on invalid/expired/tampered/malformed tokens.
  try {
    const payload = verifyToken(token);

    // 5. Attach only the identity fields — never the full token or password.
    req.user = {
      userId: payload.userId,
      email: payload.email,
    };

    next();
  } catch {
    // Swallow all JWT errors deliberately: the client receives only 401.
    // Detailed errors are intentionally not forwarded to avoid leaking token
    // structure or expiry information.
    unauthorized(res);
  }
}
