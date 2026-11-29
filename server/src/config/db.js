/**
 * MongoDB Connection
 * 
 * Connects to MongoDB using Mongoose with proper error handling,
 * connection event logging, and serverless connection caching.
 * 
 * On Vercel serverless, mongoose connection state persists across
 * warm invocations but must be re-established on cold starts.
 * This module is idempotent — calling connectDB() multiple times
 * reuses the existing connection if already connected.
 */

const mongoose = require('mongoose');
const env = require('./env');
const logger = require('../utils/logger');

let _connectionPromise = null;

const connectDB = async () => {
  // If already connected, return immediately
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  // If a connection attempt is already in progress, await it
  if (_connectionPromise) {
    return _connectionPromise;
  }

  _connectionPromise = _connectInternal();
  try {
    return await _connectionPromise;
  } finally {
    _connectionPromise = null;
  }
};

const _connectInternal = async () => {
  const primaryUri = env.mongodbUri;
  const localFallbackUri = 'mongodb://127.0.0.1:27017/hms';
  const isVercel = !!process.env.VERCEL;

  try {
    const conn = await mongoose.connect(primaryUri, {
      serverSelectionTimeoutMS: isVercel ? 10000 : 4000,
    });
    logger.info(`✅ MongoDB connected: ${conn.connection.host}/${conn.connection.name}`);
    try {
      const Role = require('../models/Role');
      await Role.ensureCanonicalRoles();
      logger.info('✅ System canonical roles verified and synchronized');
    } catch (roleErr) {
      logger.warn('⚠️ Canonical role sync warning:', roleErr.message);
    }
    attachEventHandlers();
    return conn;
  } catch (primaryErr) {
    // On Vercel there is no local MongoDB, so skip fallback
    if (!isVercel && primaryUri !== localFallbackUri) {
      logger.warn(`⚠️ Primary MongoDB connection failed (${primaryErr.message}). Attempting local fallback: ${localFallbackUri}`);
      try {
        const fallbackConn = await mongoose.connect(localFallbackUri, {
          serverSelectionTimeoutMS: 4000,
        });
        logger.info(`✅ Connected to local MongoDB fallback: ${fallbackConn.connection.host}/${fallbackConn.connection.name}`);
        attachEventHandlers();
        return fallbackConn;
      } catch (fallbackErr) {
        logger.error('❌ Both primary and local MongoDB connections failed:', fallbackErr.message);
        process.exit(1);
      }
    } else {
      logger.error('❌ MongoDB connection failed:', primaryErr.message);
      if (!isVercel) process.exit(1);
      throw primaryErr;
    }
  }
};

const attachEventHandlers = () => {
  mongoose.connection.on('error', (err) => {
    logger.error('MongoDB connection error:', err);
  });

  mongoose.connection.on('disconnected', () => {
    logger.warn('MongoDB disconnected. Attempting to reconnect...');
  });

  mongoose.connection.on('reconnected', () => {
    logger.info('MongoDB reconnected');
  });
};

module.exports = connectDB;
