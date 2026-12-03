/**
 * Browser Face Detection, 68-Point Landmark Alignment & 128-D Neural Embedding Client
 *
 * Uses @vladmandic/face-api (MIT License):
 * - ssdMobilenetv1 (CNN face detector)
 * - faceLandmark68Net (68-point facial landmark alignment & EAR/pose telemetry)
 * - faceRecognitionNet (ResNet-34 128-dimensional L2-normalized face embedding)
 *
 * All model weights are served locally from /models/face-api (zero external CDN calls).
 * Raw camera frames are processed in memory and never uploaded or stored.
 */

import * as faceapi from '@vladmandic/face-api';

export const FACE_MODEL_VERSION =
  'vladmandic-face-api-1.7.15:ssd_mobilenetv1+landmark68+resnet34_128d';

const MODEL_URI = '/models/face-api';
let modelsLoadPromise = null;

export async function loadFaceRecognitionModels() {
  if (!modelsLoadPromise) {
    modelsLoadPromise = Promise.all([
      faceapi.nets.ssdMobilenetv1.loadFromUri(MODEL_URI),
      faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URI),
      faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URI),
    ]).catch((err) => {
      modelsLoadPromise = null;
      throw err;
    });
  }
  return modelsLoadPromise;
}

function dist2D(p1, p2) {
  const dx = p1.x - p2.x;
  const dy = p1.y - p2.y;
  return Math.sqrt(dx * dx + dy * dy);
}

function computeEyeAspectRatio(eyePts) {
  if (!eyePts || eyePts.length < 6) return 0.3;
  const v1 = dist2D(eyePts[1], eyePts[5]);
  const v2 = dist2D(eyePts[2], eyePts[4]);
  const h = dist2D(eyePts[0], eyePts[3]) || 1;
  return (v1 + v2) / (2 * h);
}

export function computeEmbeddingDistance(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return Infinity;
  let sumSq = 0;
  for (let i = 0; i < a.length; i++) {
    const d = a[i] - b[i];
    sumSq += d * d;
  }
  return Math.sqrt(sumSq);
}

export function l2Normalize(vec) {
  const norm = Math.sqrt(vec.reduce((s, v) => s + v * v, 0)) || 1;
  return vec.map((v) => Math.round((v / norm) * 1e6) / 1e6);
}

export async function detectSingleFaceWithEmbedding(videoEl) {
  if (!videoEl || videoEl.readyState < 2) {
    return { status: 'not_ready' };
  }

  const detections = await faceapi
    .detectAllFaces(videoEl, new faceapi.SsdMobilenetv1Options({ minConfidence: 0.65 }))
    .withFaceLandmarks()
    .withFaceDescriptor();

  if (!detections || detections.length === 0) {
    return { status: 'no_face' };
  }
  if (detections.length > 1) {
    return { status: 'multiple_faces', faceCount: detections.length };
  }

  const det = detections[0];
  const box = det.detection.box;
  if (box.width < 80 || box.height < 80) {
    return { status: 'too_far', score: det.detection.score };
  }

  const leftEye = det.landmarks.getLeftEye();
  const rightEye = det.landmarks.getRightEye();
  const nose = det.landmarks.getNose();
  const noseTip = nose[3] || nose[0];

  const ear = (computeEyeAspectRatio(leftEye) + computeEyeAspectRatio(rightEye)) / 2;
  const noseNormX = (noseTip.x - box.x) / (box.width || 1);
  const noseNormY = (noseTip.y - box.y) / (box.height || 1);

  return {
    status: 'ok',
    faceCount: 1,
    score: Math.round(det.detection.score * 1000) / 1000,
    embedding: l2Normalize(Array.from(det.descriptor)),
    landmarks: { noseNormX, noseNormY, ear },
  };
}
