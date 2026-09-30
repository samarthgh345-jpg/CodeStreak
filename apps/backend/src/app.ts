import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import healthRoutes from './routes/healthRoutes';
import sessionRoutes from './routes/sessionRoutes';
import authRoutes from './routes/authRoutes';
import integrationRoutes from './routes/integrationRoutes';
import activityRoutes from './routes/activityRoutes';
import analyticsRoutes from './routes/analyticsRoutes';
import projectsRoutes from './routes/projectsRoutes';
import subscriptionRoutes from './routes/subscriptionRoutes';
import exportRoutes from './routes/exportRoutes';
import { notFoundHandler } from './middleware/notFound';
import { errorHandler } from './middleware/errorHandler';

const app = express();

// Trust proxy is required when hosted on platforms like Render that use a reverse proxy,
// otherwise express-rate-limit will throw ERR_ERL_UNEXPECTED_X_FORWARDED_FOR.
app.set('trust proxy', 1);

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
app.use(express.json({ 
  limit: '100kb',
  verify: (req, res, buf) => {
    (req as any).rawBody = buf;
  }
})); // Added 100kb limit to JSON parsing for DoS protection and rawBody for webhooks

// Routes
app.use('/api', healthRoutes);
app.use('/api', sessionRoutes);
app.use('/api', authRoutes);
app.use('/api', subscriptionRoutes);
app.use('/api', activityRoutes);
app.use('/api', analyticsRoutes);
app.use('/api/integrations', integrationRoutes);
app.use('/api/projects', projectsRoutes);
app.use('/api', exportRoutes);

// Error Handling
app.use(notFoundHandler);
app.use(errorHandler);

export default app;
