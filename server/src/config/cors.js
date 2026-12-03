/**
 * CORS Configuration
 *
 * Enforces an explicit allowlist of trusted origins:
 * - Configured `CLIENT_URL` and comma-separated `ALLOWED_ORIGINS`
 * - Current deployment's own Vercel system hostnames (`VERCEL_URL`, etc.)
 * - Localhost / 127.0.0.1 origins only in non-Vercel local development
 *
 * Never reflects arbitrary origins or wildcards (`*.vercel.app`) with credentials.
 */

const env = require('./env');
const ApiError = require('../utils/ApiError');

function normalizeOrigin(origin) {
  if (!origin || typeof origin !== 'string') return null;
  try {
    const parsed = new URL(origin);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

function getTrustedOrigins() {
  const configured = [
    env.clientUrl,
    ...(Array.isArray(env.allowedOrigins) ? env.allowedOrigins : []),
    ...(Array.isArray(env.vercelOrigins) ? env.vercelOrigins : []),
  ];

  const set = new Set();
  for (const item of configured) {
    const normalized = normalizeOrigin(item);
    if (normalized) set.add(normalized);
  }
  return set;
}

function isLocalhostOrigin(origin) {
  try {
    const parsed = new URL(origin);
    return (
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    );
  } catch {
    return false;
  }
}

const corsOptions = {
  origin(origin, callback) {
    // Same-origin / server-to-server / curl requests without an Origin header
    if (!origin) {
      return callback(null, true);
    }

    const normalized = normalizeOrigin(origin);
    if (!normalized) {
      return callback(ApiError.forbidden('Not allowed by CORS'));
    }

    const trustedOrigins = getTrustedOrigins();
    if (trustedOrigins.has(normalized)) {
      return callback(null, true);
    }

    // Permit localhost/127.0.0.1 dev servers when running outside Vercel production
    if (!process.env.VERCEL && !env.isProd && isLocalhostOrigin(normalized)) {
      return callback(null, true);
    }

    return callback(ApiError.forbidden('Not allowed by CORS'));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
  exposedHeaders: ['X-Total-Count'],
  optionsSuccessStatus: 204,
  maxAge: 86400, // 24 hours preflight cache
};

module.exports = corsOptions;
module.exports.getTrustedOrigins = getTrustedOrigins;
module.exports.isLocalhostOrigin = isLocalhostOrigin;
