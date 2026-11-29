/**
 * Express Application Setup
 * 
 * Configures all middleware, routes, and error handling.
 * Separated from server.js so the app can be tested without starting the server.
 */

const express = require('express');
const path = require('path');
const fs = require('fs');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const corsOptions = require('./config/cors');
const logger = require('./utils/logger');
const errorHandler = require('./middleware/errorHandler');
const ApiError = require('./utils/ApiError');
const routesModule = require('./routes/index');
const routes = typeof routesModule === 'function' ? routesModule : routesModule?.default;

const app = express();

// ─── Global Middleware ───────────────────────────────────────────

// CORS
app.use(cors(corsOptions));

// Body parsing
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(cookieParser());

// Request logging (development)
app.use((req, res, next) => {
  logger.http(`${req.method} ${req.originalUrl}`);
  next();
});

// ─── API Routes ──────────────────────────────────────────────────
app.use('/api/v1', routes);
app.use('/api', routes);

// ─── Static Frontend Serving (Unified Production Deployment) ────
const clientDistPath = path.resolve(__dirname, '../../client/dist');
if (fs.existsSync(clientDistPath)) {
  app.use(express.static(clientDistPath));
  app.get(/^(?!\/api).*/, (req, res) => {
    res.sendFile(path.join(clientDistPath, 'index.html'));
  });
} else {
  // Root fallback when frontend build is not co-located
  app.get('/', (req, res) => {
    res.json({
      success: true,
      message: 'HMS Server is running',
      version: '1.0.0',
      docs: '/api/v1/health',
    });
  });
}

// ─── 404 Handler ─────────────────────────────────────────────────

app.use((req, res, next) => {
  next(ApiError.notFound(`Route not found: ${req.method} ${req.originalUrl}`));
});

// ─── Error Handler ───────────────────────────────────────────────

app.use(errorHandler);

module.exports = app;
