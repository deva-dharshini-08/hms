/**
 * Face Recognition Template Encryption, Matching & Liveness Verification Helpers
 *
 * Security notes:
 * - Facial descriptors are encrypted at rest with AES-256-GCM; raw photos/video are never stored.
 * - Browser-based 2D camera liveness (multi-frame motion/blink delta + timestamp freshness)
 *   raises the bar against static photos, but does not prove physical hospital location
 *   or defeat advanced 3D/deepfake spoofing without dedicated depth hardware.
 */

const crypto = require('crypto');
const ApiError = require('./ApiError');

const CURRENT_FACE_MODEL_VERSION = 'vladmandic-face-api-1.7.15:ssd_mobilenetv1+landmark68+resnet34_128d';
const EXPECTED_EMBEDDING_LENGTH = 128;
// Calibrated for L2-normalized 128-dim faceRecognitionNet (ResNet-34) embeddings:
// Standard face-api threshold is 0.60; 0.52 provides stricter access-control FAR.
const DEFAULT_DISTANCE_THRESHOLD = 0.52;
const MAX_CAPTURE_AGE_MS = 90 * 1000;

function getBiometricKey() {
  const isProd = process.env.NODE_ENV === 'production';
  const bioKey = process.env.BIOMETRIC_ENCRYPTION_KEY;
  if (isProd) {
    if (!bioKey || String(bioKey).trim().length < 32) {
      throw new ApiError(500, 'BIOMETRIC_ENCRYPTION_KEY (minimum 32 characters) must be configured independently in production.');
    }
    if (process.env.JWT_SECRET && bioKey === process.env.JWT_SECRET) {
      throw new ApiError(500, 'BIOMETRIC_ENCRYPTION_KEY must be distinct from JWT_SECRET in production.');
    }
    return crypto.createHash('sha256').update(String(bioKey)).digest();
  }
  const secret = bioKey || process.env.JWT_SECRET;
  if (!secret || String(secret).trim().length < 16) {
    throw new ApiError(500, 'Biometric encryption key configuration is missing.');
  }
  return crypto.createHash('sha256').update(String(secret)).digest();
}

function normalizeDescriptor(rawDescriptor) {
  if (!Array.isArray(rawDescriptor)) {
    throw new ApiError(400, 'Face embedding must be a numeric vector.');
  }
  if (rawDescriptor.length !== EXPECTED_EMBEDDING_LENGTH) {
    throw new ApiError(
      400,
      `Incompatible face embedding dimension (${rawDescriptor.length}). Expected ${EXPECTED_EMBEDDING_LENGTH}-dimensional neural embedding.`
    );
  }

  const nums = rawDescriptor.map((v) => Number(v));
  if (nums.some((n) => !Number.isFinite(n))) {
    throw new ApiError(400, 'Face embedding contains invalid numeric values.');
  }

  const norm = Math.sqrt(nums.reduce((sum, n) => sum + n * n, 0));
  if (norm < 1e-6) {
    throw new ApiError(400, 'Face embedding has zero magnitude. Please capture a clear face frame.');
  }
  return nums.map((n) => Math.round((n / norm) * 1e6) / 1e6);
}

function encryptFaceDescriptor(descriptor) {
  const normalized = normalizeDescriptor(descriptor);
  const key = getBiometricKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const plaintext = JSON.stringify(normalized);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return {
    encryptedDescriptor: encrypted.toString('base64'),
    iv: iv.toString('base64'),
    authTag: authTag.toString('base64'),
    descriptorLength: normalized.length,
  };
}

function decryptFaceDescriptor({ encryptedDescriptor, iv, authTag }) {
  if (!encryptedDescriptor || !iv || !authTag) {
    throw new ApiError(400, 'Stored face template is incomplete or deleted.');
  }
  const key = getBiometricKey();
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    key,
    Buffer.from(iv, 'base64')
  );
  decipher.setAuthTag(Buffer.from(authTag, 'base64'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(encryptedDescriptor, 'base64')),
    decipher.final(),
  ]).toString('utf8');
  return JSON.parse(decrypted);
}

function computeCosineSimilarity(vecA, vecB) {
  if (!Array.isArray(vecA) || !Array.isArray(vecB) || vecA.length !== vecB.length || vecA.length === 0) {
    return 0;
  }
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < vecA.length; i++) {
    dot += vecA[i] * vecB[i];
    normA += vecA[i] * vecA[i];
    normB += vecB[i] * vecB[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom > 0 ? dot / denom : 0;
}

function computeEuclideanDistance(vecA, vecB) {
  if (!Array.isArray(vecA) || !Array.isArray(vecB) || vecA.length !== vecB.length || vecA.length === 0) {
    return Infinity;
  }
  let sumSq = 0;
  for (let i = 0; i < vecA.length; i++) {
    const diff = vecA[i] - vecB[i];
    sumSq += diff * diff;
  }
  return Math.sqrt(sumSq);
}

function validateLivenessPayload(liveness, nowMs = Date.now()) {
  if (!liveness || typeof liveness !== 'object') {
    throw new ApiError(400, 'Liveness verification payload is required.');
  }
  if (liveness.faceCount !== undefined && Number(liveness.faceCount) !== 1) {
    throw new ApiError(400, 'Exactly one face must be visible during biometric capture.');
  }
  if (liveness.passed !== true) {
    throw new ApiError(400, 'Liveness verification failed. Please complete the live camera check.');
  }
  const sampleCount = Number(liveness.sampleCount || 0);
  const landmarkDelta = Number(liveness.landmarkDelta ?? liveness.frameDelta ?? 0);
  const earDelta = Number(liveness.earDelta || 0);
  if (sampleCount < 2 || (landmarkDelta < 0.01 && earDelta < 0.02)) {
    throw new ApiError(400, 'Liveness check did not detect sufficient live facial or eye movement across frames.');
  }
  if (liveness.capturedAt) {
    const capMs = new Date(liveness.capturedAt).getTime();
    if (Number.isNaN(capMs) || Math.abs(nowMs - capMs) > MAX_CAPTURE_AGE_MS) {
      throw new ApiError(400, 'Biometric capture expired. Please perform a fresh live camera check.');
    }
  }
  return true;
}

function assertCompatibleModelVersion(clientModelVersion, storedTemplateVersion = null) {
  if (clientModelVersion !== CURRENT_FACE_MODEL_VERSION) {
    throw new ApiError(
      400,
      `Unsupported face recognition model version '${clientModelVersion || 'none'}'. Expected '${CURRENT_FACE_MODEL_VERSION}'.`
    );
  }
  if (storedTemplateVersion && storedTemplateVersion !== CURRENT_FACE_MODEL_VERSION) {
    throw new ApiError(
      409,
      'Your enrolled biometric template uses an older or incompatible model version. Please re-enroll your face.'
    );
  }
}

function verifyFaceMatch(liveDescriptor, storedTemplate, threshold = DEFAULT_DISTANCE_THRESHOLD) {
  const normalizedLive = normalizeDescriptor(liveDescriptor);
  const enrolledVec = decryptFaceDescriptor(storedTemplate);
  const distance = computeEuclideanDistance(normalizedLive, enrolledVec);
  const similarity = computeCosineSimilarity(normalizedLive, enrolledVec);
  const matched = distance <= threshold;
  return {
    matched,
    distance: Math.round(distance * 10000) / 10000,
    similarity: Math.round(similarity * 10000) / 10000,
    threshold,
  };
}

module.exports = {
  CURRENT_FACE_MODEL_VERSION,
  EXPECTED_EMBEDDING_LENGTH,
  DEFAULT_DISTANCE_THRESHOLD,
  normalizeDescriptor,
  encryptFaceDescriptor,
  decryptFaceDescriptor,
  computeCosineSimilarity,
  computeEuclideanDistance,
  validateLivenessPayload,
  assertCompatibleModelVersion,
  verifyFaceMatch,
};
