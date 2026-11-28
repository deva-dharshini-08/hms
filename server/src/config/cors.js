/**
 * CORS Configuration
 * 
 * Configures Cross-Origin Resource Sharing with allowed origins,
 * methods, and headers.
 */

const env = require('./env');

const corsOptions = {
  origin: function (origin, callback) {
    // Allow requests with no origin (mobile apps, curl, Postman)
    if (!origin) {
      return callback(null, true);
    }

    const allowedOrigins = [
      env.clientUrl,
      'http://localhost:5173',
      'http://localhost:3000',
      'http://172.20.5.218:5173',
      'http://172.20.5.218:3000',
    ];

    const isLocalNetwork = /^http:\/\/(localhost|127\.0\.0\.1|172\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)(:\d+)?$/.test(origin);

    if (allowedOrigins.includes(origin) || isLocalNetwork) {
      callback(null, true);
    } else if (env.isDev) {
      // In development, allow all origins but log a warning
      callback(null, true);
    } else {
      callback(new Error('Not allowed by CORS'));
    }
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
  exposedHeaders: ['X-Total-Count'],
  maxAge: 86400, // 24 hours preflight cache
};

module.exports = corsOptions;
