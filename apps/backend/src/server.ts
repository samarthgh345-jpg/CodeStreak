import dotenv from 'dotenv';
import app from './app';
import mongoose from 'mongoose';
import { connectDatabase } from './config/database';

dotenv.config();

const PORT = process.env.PORT || 5000;

async function startServer() {
  try {
    await connectDatabase();
    const server = app.listen(PORT, () => {
      console.log(`[Server] CodeStreak Backend running on port ${PORT} in ${process.env.NODE_ENV || 'development'} mode`);
    });
    
    // Set conservative timeouts for API reliability
    server.setTimeout(30000); // 30 seconds request timeout
    server.keepAliveTimeout = 65000; // 65s (slightly above typical ALB/proxy defaults)

    // Graceful shutdown handlers
    const shutdown = async (signal: string) => {
      console.log(`\n[Server] Received ${signal}. Shutting down gracefully...`);
      server.close(async () => {
        console.log('[Server] HTTP server closed.');
        try {
          await mongoose.connection.close();
          console.log('[Server] MongoDB connection closed.');
          process.exit(0);
        } catch (err) {
          console.error('[Server] Error closing MongoDB connection:', err);
          process.exit(1);
        }
      });
    };

    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));

  } catch (error) {
    console.error('[Server] Failed to start server:', error);
    process.exit(1);
  }
}

if (process.env.NODE_ENV !== 'test') {
  startServer();
}
