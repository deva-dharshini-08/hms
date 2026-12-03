/**
 * Hospital Dynamic QR Attendance Token Utilities
 *
 * Signs and verifies short-lived HMAC-SHA256 QR payloads bound to a specific
 * hospital and single-use cryptographic nonce. Never exposed to frontend code.
 */

const crypto = require('crypto');
const ApiError = require('./ApiError');

function getQrSigningSecret() {
  const secret = process.env.QR_SIGNING_SECRET || process.env.JWT_SECRET;
  if (!secret || String(secret).trim().length < 16) {
    throw new ApiError(500, 'Server QR signing configuration is missing.');
  }
  return String(secret);
}

function base64UrlEncode(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function base64UrlDecode(input) {
  const normalized = String(input || '').replace(/-/g, '+').replace(/_/g, '/');
  const pad = normalized.length % 4;
  const padded = pad ? normalized + '='.repeat(4 - pad) : normalized;
  return Buffer.from(padded, 'base64').toString('utf8');
}

function generateQrNonce() {
  return crypto.randomBytes(16).toString('hex');
}

/**
 * Create a cryptographically signed QR token string for a hospital.
 */
function createSignedAttendanceQr({
  hospitalId,
  nonce = generateQrNonce(),
  ttlSeconds = 45,
  action = 'any',
  nowMs = Date.now(),
}) {
  if (!hospitalId) {
    throw new ApiError(400, 'Hospital ID is required to generate an attendance QR token.');
  }
  const clampedTtl = Math.min(60, Math.max(30, Number(ttlSeconds) || 45));
  const iat = Math.floor(nowMs / 1000);
  const exp = iat + clampedTtl;

  const payload = {
    v: 1,
    h: String(hospitalId),
    n: String(nonce),
    a: action || 'any',
    iat,
    exp,
  };

  const payloadB64 = base64UrlEncode(JSON.stringify(payload));
  const sig = crypto
    .createHmac('sha256', getQrSigningSecret())
    .update(payloadB64)
    .digest();
  const sigB64 = base64UrlEncode(sig);

  return {
    token: `${payloadB64}.${sigB64}`,
    nonce: payload.n,
    expiresAt: new Date(exp * 1000),
    expiresInSeconds: clampedTtl,
  };
}

/**
 * Verify QR token signature and expiry.
 */
function verifySignedAttendanceQr(tokenString, nowMs = Date.now()) {
  if (!tokenString || typeof tokenString !== 'string') {
    throw new ApiError(400, 'QR token is required.');
  }
  const trimmed = tokenString.trim();
  const parts = trimmed.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    throw new ApiError(400, 'Invalid attendance QR token format.');
  }

  const [payloadB64, providedSigB64] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getQrSigningSecret())
    .update(payloadB64)
    .digest();
  const expectedSigB64 = base64UrlEncode(expectedSig);

  const a = Buffer.from(providedSigB64);
  const b = Buffer.from(expectedSigB64);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    throw new ApiError(401, 'Invalid attendance QR signature.');
  }

  let payload;
  try {
    payload = JSON.parse(base64UrlDecode(payloadB64));
  } catch {
    throw new ApiError(400, 'Corrupted attendance QR payload.');
  }

  if (!payload?.h || !payload?.n || !payload?.exp) {
    throw new ApiError(400, 'Incomplete attendance QR payload.');
  }

  const nowSec = Math.floor(nowMs / 1000);
  if (Number(payload.exp) <= nowSec) {
    throw new ApiError(400, 'Attendance QR code has expired. Please scan a fresh QR code.');
  }

  return {
    hospitalId: String(payload.h),
    nonce: String(payload.n),
    action: payload.a || 'any',
    iat: Number(payload.iat),
    exp: Number(payload.exp),
  };
}

module.exports = {
  generateQrNonce,
  createSignedAttendanceQr,
  verifySignedAttendanceQr,
};
