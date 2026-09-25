// Augment the Express Request type to carry authenticated user information.
//
// `user` is optional because unauthenticated routes also use the same Request
// type. Controllers on protected routes can safely access `req.user!` after
// `requireAuth` middleware has already validated and attached it.

import 'express';

declare global {
  namespace Express {
    interface Request {
      /**
       * Set by `requireAuth` middleware after successful JWT verification.
       * Contains only the non-sensitive identity fields from the token.
       */
      user?: {
        userId: string;
        email: string;
      };
    }
  }
}
