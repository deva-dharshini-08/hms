/**
 * Environment Configuration
 * 
 * Validates and exports all environment variables.
 * Fails fast on startup if required variables are missing.
 */

const path = require('path');
const fs = require('fs');

// Load server/.env first so configuration is consistent regardless of working directory,
// with fallback to process.cwd()/.env or default dotenv resolution.
const serverEnvPath = path.resolve(__dirname, '../../.env');
const localEnvPath = path.resolve(process.cwd(), '.env');

if (fs.existsSync(serverEnvPath)) {
  require('dotenv').config({ path: serverEnvPath });
} else if (fs.existsSync(localEnvPath)) {
  require('dotenv').config({ path: localEnvPath });
} else {
  require('dotenv').config();
}

const requiredVars = [
  'MONGODB_URI',
  'JWT_SECRET',
  'JWT_REFRESH_SECRET',
];

// Validate required environment variables on startup
const missing = requiredVars.filter((key) => !process.env[key]);
if (missing.length > 0) {
  const msg = `Missing required environment variables: ${missing.join(', ')}`;
  console.error(`❌ ${msg}`);
  console.error('   Please check your .env file. See .env.example for reference.');
  if (process.env.VERCEL) {
    throw new Error(msg);
  }
  process.exit(1);
}

const env = {
  // Server
  nodeEnv: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT, 10) || 5000,
  isDev: (process.env.NODE_ENV || 'development') === 'development',
  isProd: process.env.NODE_ENV === 'production',

  // MongoDB
  mongodbUri:
    process.env.NODE_ENV === 'test'
      ? (process.env.MONGODB_TEST_URI || 'mongodb://127.0.0.1:27017/hms_test')
      : (process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/hms'),

  // JWT
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  jwtRefreshSecret: process.env.JWT_REFRESH_SECRET,
  jwtRefreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '30d',

  // CORS
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  allowedOrigins: (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean),
  vercelOrigins: [
    process.env.VERCEL_URL,
    process.env.VERCEL_BRANCH_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL,
  ]
    .filter(Boolean)
    .map((host) => (host.startsWith('http') ? host : `https://${host}`)),

  // Super Admin Credentials from Environment
  superAdminEmail: (process.env.SUPER_ADMIN_EMAIL || '').toLowerCase().trim(),
  superAdminPasswordHash: (process.env.SUPER_ADMIN_PASSWORD_HASH || '').trim(),

  // Logging
  logLevel: process.env.LOG_LEVEL || 'info',

  // SMTP / Email Configuration
  smtpHost: process.env.SMTP_HOST || '',
  smtpPort: parseInt(process.env.SMTP_PORT, 10) || 587,
  smtpSecure: process.env.SMTP_SECURE === 'true' || process.env.SMTP_PORT === '465',
  smtpUser: process.env.SMTP_USER || '',
  smtpPassword: process.env.SMTP_PASSWORD || process.env.SMTP_PASS || '',
  smtpFrom: process.env.SMTP_FROM || 'Hospital Management System <no-reply@hms.org>',
};

module.exports = env;
