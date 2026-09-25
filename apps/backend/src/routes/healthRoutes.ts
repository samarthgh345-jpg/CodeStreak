import { Router } from 'express';
import { getDatabaseStatus } from '../config/database';

const router = Router();

router.get('/health', (req, res) => {
  const dbStatus = getDatabaseStatus();

  return res.status(200).json({
    success: true,
    status: 'ok',
    database: dbStatus,
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV || 'development',
  });
});

router.get('/health/ready', (req, res) => {
  const dbStatus = getDatabaseStatus();
  
  if (dbStatus !== 'connected') {
    return res.status(503).json({
      success: false,
      status: 'unavailable',
      database: dbStatus,
    });
  }

  return res.status(200).json({
    success: true,
    status: 'ready',
    database: dbStatus,
  });
});

export default router;
