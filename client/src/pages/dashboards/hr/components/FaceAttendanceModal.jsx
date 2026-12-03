import { useState, useEffect, useRef, useCallback } from 'react';
import {
  Camera,
  X,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  UserCheck,
  FileWarning,
} from 'lucide-react';
import { hrService } from '../../../../services/hr.service';
import { unwrapData } from '../../../../utils/apiResponse';
import {
  FACE_MODEL_VERSION,
  loadFaceRecognitionModels,
  detectSingleFaceWithEmbedding,
  computeEmbeddingDistance,
  l2Normalize,
} from '../../../../utils/faceRecognitionClient';

export default function FaceAttendanceModal({
  isOpen,
  onClose,
  mode = 'check_in', // 'enroll' | 'check_in' | 'check_out' | 'exception'
  faceStatus = null,
  onSuccess,
}) {
  const [consentChecked, setConsentChecked] = useState(false);
  const [exceptionReason, setExceptionReason] = useState('');
  const [notes, setNotes] = useState('');
  const [modelsReady, setModelsReady] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [liveHint, setLiveHint] = useState({ type: 'info', text: 'Initializing neural face models...' });
  const [progressText, setProgressText] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const pollRef = useRef(null);

  const stopCamera = useCallback(() => {
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }, []);

  const startLivePreviewChecks = useCallback(() => {
    if (pollRef.current) clearInterval(pollRef.current);
    pollRef.current = setInterval(async () => {
      if (!videoRef.current || videoRef.current.readyState < 2) return;
      try {
        const res = await detectSingleFaceWithEmbedding(videoRef.current);
        if (res.status === 'no_face') {
          setLiveHint({ type: 'warn', text: 'No face detected — center your face in front of the camera.' });
        } else if (res.status === 'multiple_faces') {
          setLiveHint({ type: 'error', text: `Multiple faces detected (${res.faceCount}). Ensure only you are in frame.` });
        } else if (res.status === 'too_far') {
          setLiveHint({ type: 'warn', text: 'Move slightly closer so your face is clearly visible.' });
        } else if (res.status === 'ok') {
          setLiveHint({
            type: 'ok',
            text: `Face detected (${Math.round(res.score * 100)}% confidence). Blink or turn slightly when verifying.`,
          });
        }
      } catch {
        // ignore transient preview frame error
      }
    }, 650);
  }, []);

  const initCameraAndModels = useCallback(async () => {
    setError('');
    setProgressText('');
    setModelsReady(false);

    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Camera API is unavailable in this browser. You may request a non-biometric exception.');
      return;
    }

    try {
      setLiveHint({ type: 'info', text: 'Loading neural face detection & recognition models...' });
      await loadFaceRecognitionModels();
      setModelsReady(true);

      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
      });
      streamRef.current = stream;
      setCameraActive(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      setLiveHint({ type: 'info', text: 'Camera active. Position your face clearly in the frame.' });
      startLivePreviewChecks();
    } catch (err) {
      setError(err?.message || 'Unable to load face models or access camera.');
      stopCamera();
    }
  }, [startLivePreviewChecks, stopCamera]);

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      setError('');
      setProgressText('');
      setConsentChecked(false);
      setExceptionReason('');
      setNotes('');
      return;
    }
    if (mode !== 'exception') {
      initCameraAndModels();
    }
    return () => {
      stopCamera();
    };
  }, [isOpen, mode, initCameraAndModels, stopCamera]);

  const captureMultiFrameNeuralEmbedding = async () => {
    if (!modelsReady || !videoRef.current || videoRef.current.readyState < 2) {
      throw new Error('Face models or camera feed are not ready yet.');
    }

    const frames = [];
    for (let i = 1; i <= 3; i++) {
      setProgressText(`Analyzing frame ${i} of 3 (please blink or move slightly)...`);
      const det = await detectSingleFaceWithEmbedding(videoRef.current);
      if (det.status === 'no_face') {
        throw new Error('No face detected. Please keep your face centered and well-lit.');
      }
      if (det.status === 'multiple_faces') {
        throw new Error('Multiple faces detected. Only one employee may be in frame.');
      }
      if (det.status === 'too_far') {
        throw new Error('Face is too far from the camera. Please move closer.');
      }
      if (det.status !== 'ok') {
        throw new Error('Camera frame not ready. Please retry.');
      }
      frames.push(det);
      if (i < 3) {
        await new Promise((r) => setTimeout(r, 450));
      }
    }

    // Ensure all 3 frames belong to the same person (prevent mid-capture swap)
    for (let i = 1; i < frames.length; i++) {
      const d = computeEmbeddingDistance(frames[0].embedding, frames[i].embedding);
      if (d > 0.45) {
        throw new Error('Face consistency check failed across frames. Please hold steady and retry.');
      }
    }

    // Landmark-based liveness check across frames (pose shift or eye blink delta)
    let maxLandmarkDelta = 0;
    let maxEarDelta = 0;
    for (let i = 1; i < frames.length; i++) {
      const dx = frames[i].landmarks.noseNormX - frames[0].landmarks.noseNormX;
      const dy = frames[i].landmarks.noseNormY - frames[0].landmarks.noseNormY;
      const lDelta = Math.sqrt(dx * dx + dy * dy);
      const eDelta = Math.abs(frames[i].landmarks.ear - frames[0].landmarks.ear);
      if (lDelta > maxLandmarkDelta) maxLandmarkDelta = lDelta;
      if (eDelta > maxEarDelta) maxEarDelta = eDelta;
    }

    const passed = maxLandmarkDelta >= 0.01 || maxEarDelta >= 0.02;
    if (!passed) {
      throw new Error('Liveness check did not detect natural movement or blinking. Please blink or slightly turn your head.');
    }

    // Average and L2-normalize the 3 128-dim ResNet-34 embeddings
    const dim = frames[0].embedding.length;
    const avg = new Array(dim).fill(0);
    for (const f of frames) {
      for (let j = 0; j < dim; j++) avg[j] += f.embedding[j] / frames.length;
    }

    return {
      descriptor: l2Normalize(avg),
      modelVersion: FACE_MODEL_VERSION,
      liveness: {
        passed: true,
        faceCount: 1,
        sampleCount: frames.length,
        landmarkDelta: Math.round(maxLandmarkDelta * 10000) / 10000,
        earDelta: Math.round(maxEarDelta * 10000) / 10000,
        challengeType: 'landmark68_motion_and_ear',
        capturedAt: new Date().toISOString(),
      },
    };
  };

  const handleBiometricSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (mode === 'enroll' && !consentChecked) {
      setError('Please confirm informed biometric consent before enrolling.');
      return;
    }

    setLoading(true);
    try {
      setProgressText('Requesting single-use server challenge...');
      const challengeRes = await hrService.createFaceChallenge(mode);
      const challengeData = unwrapData(challengeRes, {});
      if (!challengeData?.challengeNonce) {
        throw new Error('Unable to obtain server verification challenge.');
      }

      const payload = await captureMultiFrameNeuralEmbedding();
      payload.challengeNonce = challengeData.challengeNonce;
      setProgressText('Verifying with HMS server...');

      let res;
      if (mode === 'enroll') {
        res = await hrService.enrollFaceTemplate({
          ...payload,
          consentGiven: true,
          consentTextVersion: 'v1.0',
        });
      } else if (mode === 'check_in') {
        res = await hrService.faceCheckIn({ ...payload, notes: notes.trim() });
      } else {
        res = await hrService.faceCheckOut({ ...payload, notes: notes.trim() });
      }

      stopCamera();
      if (onSuccess) onSuccess(unwrapData(res, null), mode);
      onClose();
    } catch (err) {
      setProgressText('');
      setError(err?.response?.data?.message || err?.message || 'Face verification failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleExceptionAttendance = async () => {
    setLoading(true);
    setError('');
    try {
      const payload = { useException: true, notes: notes.trim() };
      const res = mode === 'check_in'
        ? await hrService.faceCheckIn(payload)
        : await hrService.faceCheckOut(payload);
      stopCamera();
      if (onSuccess) onSuccess(unwrapData(res, null), mode);
      onClose();
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Exception attendance failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleExceptionRequestSubmit = async (e) => {
    e.preventDefault();
    if (!exceptionReason.trim() || exceptionReason.trim().length < 5) {
      setError('Please enter a reason (minimum 5 characters).');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await hrService.requestNonBiometricException({ reason: exceptionReason.trim() });
      if (onSuccess) onSuccess(unwrapData(res, null), 'exception');
      onClose();
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Unable to submit exception request.');
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  const hasApprovedException = faceStatus?.nonBiometricException?.status === 'approved';
  const titleMap = {
    enroll: faceStatus?.enrolled || faceStatus?.requiresReEnrollment
      ? 'Re-Enroll Face Template'
      : 'Enroll Face for Attendance',
    check_in: 'Morning Check In — Face Verification',
    check_out: 'Evening Check Out — Face Verification',
    exception: 'Request Non-Biometric Attendance Exception',
  };

  const hintColors = {
    ok: { bg: '#f0fdf4', border: '#bbf7d0', text: '#15803d' },
    warn: { bg: '#fffbeb', border: '#fde68a', text: '#b45309' },
    error: { bg: '#fef2f2', border: '#fecaca', text: '#b91c1c' },
    info: { bg: '#f8fafc', border: '#e2e8f0', text: '#334155' },
  };
  const hc = hintColors[liveHint.type] || hintColors.info;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={titleMap[mode]}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15, 23, 42, 0.6)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1050,
        padding: '1rem',
      }}
    >
      <div
        style={{
          background: '#ffffff',
          borderRadius: '14px',
          width: '100%',
          maxWidth: '520px',
          boxShadow: '0 20px 45px rgba(15, 23, 42, 0.25)',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '1rem 1.25rem',
            borderBottom: '1px solid #e2e8f0',
            background: '#f8fafc',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
            {mode === 'exception' ? <FileWarning size={20} color="#d97706" /> : <UserCheck size={20} color="#0891b2" />}
            <h3 style={{ margin: 0, fontSize: '1.02rem', fontWeight: 700, color: '#0f172a' }}>
              {titleMap[mode]}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: '#64748b' }}
            aria-label="Close modal"
          >
            <X size={18} />
          </button>
        </div>

        <div style={{ padding: '1.25rem' }}>
          {error && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.7rem 0.9rem', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '8px', color: '#b91c1c', fontSize: '0.83rem', marginBottom: '0.9rem' }}>
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          )}

          {mode === 'exception' ? (
            <form onSubmit={handleExceptionRequestSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
              <p style={{ margin: 0, fontSize: '0.84rem', color: '#475569' }}>
                If you cannot use camera-based face verification, submit a request for HR approval.
              </p>
              <div>
                <label htmlFor="exception-reason" style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                  Reason for Non-Biometric Exception *
                </label>
                <textarea
                  id="exception-reason"
                  rows={3}
                  value={exceptionReason}
                  onChange={(e) => setExceptionReason(e.target.value)}
                  placeholder="Describe why face verification cannot be used..."
                  style={{ width: '100%', padding: '0.55rem 0.7rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.84rem', boxSizing: 'border-box' }}
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
                <button type="button" onClick={onClose} style={{ padding: '0.5rem 0.9rem', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#ffffff', fontWeight: 600, cursor: 'pointer' }}>
                  Cancel
                </button>
                <button type="submit" disabled={loading} style={{ padding: '0.5rem 1rem', borderRadius: '8px', border: 'none', background: '#d97706', color: '#ffffff', fontWeight: 600, cursor: 'pointer' }}>
                  {loading ? 'Submitting...' : 'Submit Exception Request'}
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleBiometricSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem', background: '#f0f9ff', padding: '0.65rem 0.85rem', borderRadius: '8px', border: '1px solid #bae6fd', fontSize: '0.78rem', color: '#0369a1' }}>
                <ShieldCheck size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
                <span>
                  Uses 128-D neural face embeddings encrypted with AES-256-GCM; raw photos/video are never saved. Browser 2D liveness detects static-photo attempts but cannot defeat advanced deepfakes/3D masks or prove physical hospital location without on-site hardware.
                </span>
              </div>

              <div style={{ position: 'relative', background: '#0f172a', borderRadius: '10px', overflow: 'hidden', minHeight: '215px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <video
                  ref={videoRef}
                  muted
                  playsInline
                  style={{ width: '100%', maxHeight: '240px', objectFit: 'cover', transform: 'scaleX(-1)', display: cameraActive ? 'block' : 'none' }}
                />
                {!cameraActive && (
                  <div style={{ color: '#94a3b8', fontSize: '0.84rem', textAlign: 'center', padding: '1rem' }}>
                    <Camera size={28} style={{ margin: '0 auto 0.4rem auto' }} />
                    <div>Allow camera permission when prompted...</div>
                    <button type="button" onClick={initCameraAndModels} style={{ marginTop: '0.5rem', padding: '0.35rem 0.75rem', borderRadius: '6px', border: '1px solid #475569', background: '#1e293b', color: '#ffffff', cursor: 'pointer', fontSize: '0.78rem' }}>
                      <RefreshCw size={12} /> Retry Camera
                    </button>
                  </div>
                )}
              </div>

              <div style={{ padding: '0.5rem 0.75rem', borderRadius: '8px', background: hc.bg, border: `1px solid ${hc.border}`, color: hc.text, fontSize: '0.79rem', fontWeight: 600 }}>
                {progressText || liveHint.text}
              </div>

              {mode === 'enroll' && (
                <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem', fontSize: '0.8rem', color: '#334155', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={consentChecked}
                    onChange={(e) => setConsentChecked(e.target.checked)}
                    style={{ marginTop: '3px' }}
                  />
                  <span>
                    I give informed consent to enroll my encrypted 128-D neural face template for HMS attendance verification. I may delete or revoke it at any time.
                  </span>
                </label>
              )}

              {(mode === 'check_in' || mode === 'check_out') && (
                <div>
                  <label htmlFor="face-notes" style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#334155', marginBottom: '0.3rem' }}>
                    Shift Notes (optional)
                  </label>
                  <input
                    id="face-notes"
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Optional note..."
                    style={{ width: '100%', padding: '0.45rem 0.65rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.83rem', boxSizing: 'border-box' }}
                  />
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                {hasApprovedException && (mode === 'check_in' || mode === 'check_out') ? (
                  <button
                    type="button"
                    disabled={loading}
                    onClick={handleExceptionAttendance}
                    style={{ padding: '0.48rem 0.85rem', borderRadius: '8px', border: '1px solid #f59e0b', background: '#fffbeb', color: '#b45309', fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer' }}
                  >
                    Use Approved Exception
                  </button>
                ) : <span />}

                <div style={{ display: 'flex', gap: '0.6rem' }}>
                  <button type="button" onClick={onClose} style={{ padding: '0.5rem 0.9rem', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#ffffff', fontWeight: 600, cursor: 'pointer' }}>
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={loading || !cameraActive || !modelsReady}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.4rem',
                      padding: '0.5rem 1.05rem',
                      borderRadius: '8px',
                      border: 'none',
                      background: cameraActive && modelsReady ? '#0891b2' : '#cbd5e1',
                      color: '#ffffff',
                      fontWeight: 600,
                      cursor: loading || !cameraActive || !modelsReady ? 'not-allowed' : 'pointer',
                    }}
                  >
                    <CheckCircle2 size={15} />
                    <span>
                      {loading
                        ? 'Verifying...'
                        : mode === 'enroll'
                          ? 'Enroll Face'
                          : mode === 'check_out'
                            ? 'Verify & Check Out'
                            : 'Verify & Check In'}
                    </span>
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
