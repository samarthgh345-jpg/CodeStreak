import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import healthRoutes from './routes/healthRoutes';
import sessionRoutes from './routes/sessionRoutes';
import authRoutes from './routes/authRoutes';
import { notFoundHandler } from './middleware/notFound';
import { errorHandler } from './middleware/errorHandler';

const app = express();

// Middleware
// Use Helmet for basic HTTP security headers.
// Safe defaults are used.
app.use(helmet());

let allowedOrigin = process.env.CORS_ORIGIN;
if (process.env.NODE_ENV === 'production' && !allowedOrigin) {
  throw new Error('CORS_ORIGIN environment variable is required in production');
}
allowedOrigin = allowedOrigin || '*';
app.use(cors({ origin: allowedOrigin }));
app.use(express.json({ limit: '100kb' })); // Added 100kb limit to JSON parsing for DoS protection

// Routes
app.use('/api', healthRoutes);
app.use('/api', sessionRoutes);
app.use('/api', authRoutes);

// Error Handling
app.use(notFoundHandler);
app.use(errorHandler);

export default app;
