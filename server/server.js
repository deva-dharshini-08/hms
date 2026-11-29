/**
 * HMS Server Entry Point
 * 
 * Connects to the database, then starts the Express server.
 * Exports the Express app for Vercel's serverless adapter.
 */

const env = require('./src/config/env');
const connectDB = require('./src/config/db');
const app = require('./src/app');
const logger = require('./src/utils/logger');

// Establish MongoDB connection once at cold start.
// connectDB() is idempotent — Mongoose reuses the existing connection if already connected.
const dbReady = connectDB().catch((err) => {
  logger.error('Cold-start MongoDB connection failed:', err.message);
  if (!process.env.VERCEL) {
    process.exit(1);
  }
});

// When running locally (not on Vercel), start the HTTP listener.
if (!process.env.VERCEL) {
  const startServer = async () => {
    await dbReady;
    app.listen(env.port, '0.0.0.0', () => {
      logger.info(`🏥 HMS Server running on port ${env.port} [${env.nodeEnv}] (Host: 0.0.0.0)`);
      logger.info(`   Health check: http://localhost:${env.port}/api/v1/health`);
    });
  };

  // Handle unhandled promise rejections
  process.on('unhandledRejection', (reason) => {
    logger.error('Unhandled Rejection:', reason);
    process.exit(1);
  });

  // Handle uncaught exceptions
  process.on('uncaughtException', (error) => {
    logger.error('Uncaught Exception:', error);
    process.exit(1);
  });

  startServer();
}

// Export the Express app for Vercel's serverless Express adapter
module.exports = app;
