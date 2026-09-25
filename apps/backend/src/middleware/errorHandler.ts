import { Request, Response, NextFunction } from 'express';

export function errorHandler(err: any, req: Request, res: Response, next: NextFunction) {
  console.error('[ServerError]', err);

  const statusCode = err.statusCode || res.statusCode !== 200 ? res.statusCode : 500;
  
  // Do not leak stack traces or internal errors to the client in production
  let message = err.message || 'Internal Server Error';
  if (statusCode >= 500 && process.env.NODE_ENV === 'production') {
    message = 'Internal Server Error';
  }

  res.status(statusCode >= 400 ? statusCode : 500).json({
    success: false,
    error: {
      message,
    },
  });
}
