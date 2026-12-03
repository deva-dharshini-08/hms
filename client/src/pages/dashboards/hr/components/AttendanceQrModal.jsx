import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  QrCode,
  X,
  RefreshCw,
  Copy,
  Check,
  Camera,
  ShieldCheck,
  AlertCircle,
  Clock,
} from 'lucide-react';
import { hrService } from '../../../../services/hr.service';
import { unwrapData } from '../../../../utils/apiResponse';

/**
 * Deterministic visual QR-style matrix SVG for displaying the signed token
 * without external CDN dependencies.
 */
function TokenMatrixSvg({ value = '', size = 180 }) {
  const cells = 21;
  const cellSize = size / cells;

  const rects = useMemo(() => {
    const out = [];
    const str = String(value || '');
    const isFinder = (r, c) =>
      (r < 7 && c < 7) ||
      (r < 7 && c >= cells - 7) ||
      (r >= cells - 7 && c < 7);

    const isFinderFilled = (r, c) => {
      const checkBox = (lr, lc) => {
        if (lr === 0 || lr === 6 || lc === 0 || lc === 6) return true;
        if (lr >= 2 && lr <= 4 && lc >= 2 && lc <= 4) return true;
        return false;
      };
      if (r < 7 && c < 7) return checkBox(r, c);
      if (r < 7 && c >= cells - 7) return checkBox(r, c - (cells - 7));
      if (r >= cells - 7 && c < 7) return checkBox(r - (cells - 7), c);
      return false;
    };

    let seed = 2166136261;
    for (let i = 0; i < str.length; i++) {
      seed ^= str.charCodeAt(i);
      seed = Math.imul(seed, 16777619);
    }

    for (let r = 0; r < cells; r++) {
      for (let c = 0; c < cells; c++) {
        let filled;
        if (isFinder(r, c)) {
          filled = isFinderFilled(r, c);
        } else {
          const idx = r * cells + c;
          const charCode = str.length > 0 ? str.charCodeAt(idx % str.length) : 0;
          const hash = Math.imul(seed ^ (idx * 2654435761), charCode + 31) >>> 0;
          filled = (hash & 1) === 1;
        }
        if (filled) {
          out.push(
            <rect
              key={`${r}-${c}`}
              x={c * cellSize}
              y={r * cellSize}
              width={cellSize + 0.2}
              height={cellSize + 0.2}
              fill="#0f172a"
            />
          );
        }
      }
    }
    return out;
  }, [value, cellSize]);

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      role="img"
      aria-label="Dynamic Hospital Attendance QR"
      style={{ background: '#ffffff', padding: '10px', borderRadius: '12px', border: '1px solid #cbd5e1' }}
    >
      {rects}
    </svg>
  );
}

export default function AttendanceQrModal({
  isOpen,
  onClose,
  mode = 'scan', // 'generate' | 'scan'
  initialAction = 'check_in', // 'check_in' | 'check_out'
  onSuccess,
}) {
  // Generate state
  const [qrData, setQrData] = useState(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [copied, setCopied] = useState(false);

  // Scan state
  const [action, setAction] = useState(initialAction);
  const [qrTokenInput, setQrTokenInput] = useState('');
  const [notes, setNotes] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraStatus, setCameraStatus] = useState('');

  // Shared state
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const scanTimerRef = useRef(null);

  useEffect(() => {
    setAction(initialAction || 'check_in');
  }, [initialAction, isOpen]);

  const stopCamera = useCallback(() => {
    if (scanTimerRef.current) {
      clearInterval(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }, []);

  const fetchGeneratedQr = useCallback(async () => {
    setLoading(true);
    setError('');
    setCopied(false);
    try {
      const res = await hrService.generateAttendanceQr({ ttlSeconds: 45, action: 'any' });
      const data = unwrapData(res, null);
      setQrData(data);
      const expMs = data?.expiresAt ? new Date(data.expiresAt).getTime() : Date.now() + 45000;
      setSecondsLeft(Math.max(0, Math.ceil((expMs - Date.now()) / 1000)));
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Unable to generate attendance QR.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      setError('');
      setQrTokenInput('');
      setNotes('');
      return;
    }
    if (mode === 'generate') {
      fetchGeneratedQr();
    }
    return () => {
      stopCamera();
    };
  }, [isOpen, mode, fetchGeneratedQr, stopCamera]);

  // Countdown timer for generated QR
  useEffect(() => {
    if (!isOpen || mode !== 'generate' || !qrData?.expiresAt) return undefined;
    const timer = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((new Date(qrData.expiresAt).getTime() - Date.now()) / 1000));
      setSecondsLeft(remaining);
    }, 1000);
    return () => clearInterval(timer);
  }, [isOpen, mode, qrData]);

  const handleCopyToken = async () => {
    if (!qrData?.token) return;
    try {
      await navigator.clipboard.writeText(qrData.token);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const handleStartCamera = async () => {
    setError('');
    setCameraStatus('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraStatus('Camera API unavailable in this browser. Paste the QR token below.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      streamRef.current = stream;
      setCameraActive(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }

      if (typeof window !== 'undefined' && 'BarcodeDetector' in window) {
        const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
        setCameraStatus('Camera active. Point at the hospital attendance QR code.');
        scanTimerRef.current = setInterval(async () => {
          if (!videoRef.current || videoRef.current.readyState < 2) return;
          try {
            const codes = await detector.detect(videoRef.current);
            if (codes && codes.length > 0 && codes[0].rawValue) {
              setQrTokenInput(codes[0].rawValue);
              stopCamera();
              setCameraStatus('QR code captured. Click Submit to verify.');
            }
          } catch {
            // ignore frame detection errors
          }
        }, 500);
      } else {
        setCameraStatus('Camera preview active, but native QR decoding is unsupported in this browser. Paste the QR token below.');
      }
    } catch (err) {
      setCameraStatus(err?.message || 'Unable to access camera. Paste the QR token below.');
      stopCamera();
    }
  };

  const handleScanSubmit = async (e) => {
    e.preventDefault();
    if (!qrTokenInput.trim()) {
      setError('Please scan or paste a valid hospital attendance QR token.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await hrService.scanAttendanceQr({
        qrToken: qrTokenInput.trim(),
        action,
        notes: notes.trim(),
      });
      const data = unwrapData(res, null);
      stopCamera();
      if (onSuccess) onSuccess(data, action);
      onClose();
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'QR attendance verification failed.');
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={mode === 'generate' ? 'Hospital Attendance QR Generator' : 'Scan Hospital Attendance QR'}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15, 23, 42, 0.55)',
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
          maxWidth: '480px',
          boxShadow: '0 20px 45px rgba(15, 23, 42, 0.25)',
          overflow: 'hidden',
        }}
      >
        {/* Header */}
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
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <QrCode size={20} style={{ color: '#0891b2' }} />
            <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: '#0f172a' }}>
              {mode === 'generate'
                ? 'Dynamic Hospital Attendance QR'
                : action === 'check_out'
                  ? 'Scan QR to Check Out'
                  : 'Scan QR to Check In'}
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
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                padding: '0.7rem 0.9rem',
                background: '#fef2f2',
                border: '1px solid #fecaca',
                borderRadius: '8px',
                color: '#b91c1c',
                fontSize: '0.83rem',
                marginBottom: '1rem',
              }}
            >
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          )}

          {mode === 'generate' ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.9rem' }}>
              <div style={{ fontSize: '0.84rem', color: '#475569', textAlign: 'center' }}>
                Hospital: <strong>{qrData?.hospitalName || 'Current Hospital'}</strong>
                <br />
                Single-use signed QR token (expires automatically to prevent replay).
              </div>

              {loading && !qrData ? (
                <div style={{ padding: '2rem', color: '#64748b', fontSize: '0.9rem' }}>
                  Generating signed QR...
                </div>
              ) : qrData?.token ? (
                <>
                  <TokenMatrixSvg value={qrData.token} size={185} />
                  <div
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.4rem',
                      padding: '0.35rem 0.75rem',
                      borderRadius: '9999px',
                      background: secondsLeft > 10 ? '#ecfeff' : '#fef2f2',
                      color: secondsLeft > 10 ? '#0e7490' : '#dc2626',
                      fontSize: '0.82rem',
                      fontWeight: 700,
                    }}
                  >
                    <Clock size={14} />
                    <span>{secondsLeft > 0 ? `Expires in ${secondsLeft}s` : 'QR Expired — Refresh Required'}</span>
                  </div>

                  <div style={{ width: '100%' }}>
                    <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: '#64748b', marginBottom: '0.3rem' }}>
                      Signed QR Payload (for desktop / demo verification)
                    </label>
                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                      <input
                        type="text"
                        readOnly
                        value={qrData.token}
                        style={{
                          flex: 1,
                          padding: '0.45rem 0.65rem',
                          borderRadius: '8px',
                          border: '1px solid #cbd5e1',
                          fontSize: '0.75rem',
                          fontFamily: 'monospace',
                          background: '#f8fafc',
                        }}
                      />
                      <button
                        type="button"
                        onClick={handleCopyToken}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.3rem',
                          padding: '0.45rem 0.75rem',
                          borderRadius: '8px',
                          border: '1px solid #cbd5e1',
                          background: '#ffffff',
                          cursor: 'pointer',
                          fontSize: '0.8rem',
                          fontWeight: 600,
                        }}
                      >
                        {copied ? <Check size={14} color="#15803d" /> : <Copy size={14} />}
                        <span>{copied ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                  </div>
                </>
              ) : null}

              <div style={{ display: 'flex', gap: '0.6rem', width: '100%', justifyContent: 'flex-end', marginTop: '0.25rem' }}>
                <button
                  type="button"
                  onClick={fetchGeneratedQr}
                  disabled={loading}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                    background: '#0891b2',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '8px',
                    padding: '0.5rem 1rem',
                    fontSize: '0.85rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  <RefreshCw size={14} />
                  <span>Generate Fresh QR</span>
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleScanSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', background: '#f0f9ff', padding: '0.65rem 0.85rem', borderRadius: '8px', border: '1px solid #bae6fd', fontSize: '0.82rem', color: '#0369a1' }}>
                <ShieldCheck size={16} />
                <span>Server-verified timestamp &amp; hospital-scoped single-use QR check.</span>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                  Attendance Action
                </label>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  {['check_in', 'check_out'].map((act) => (
                    <button
                      key={act}
                      type="button"
                      onClick={() => setAction(act)}
                      style={{
                        flex: 1,
                        padding: '0.5rem',
                        borderRadius: '8px',
                        border: action === act ? '2px solid #0891b2' : '1px solid #cbd5e1',
                        background: action === act ? '#ecfeff' : '#ffffff',
                        color: action === act ? '#0e7490' : '#475569',
                        fontWeight: 600,
                        fontSize: '0.83rem',
                        cursor: 'pointer',
                      }}
                    >
                      {act === 'check_in' ? 'Check In' : 'Check Out'}
                    </button>
                  ))}
                </div>
              </div>

              {/* Camera scanner */}
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
                  <span style={{ fontSize: '0.78rem', fontWeight: 600, color: '#334155' }}>Camera Scanner</span>
                  <button
                    type="button"
                    onClick={cameraActive ? stopCamera : handleStartCamera}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.35rem',
                      padding: '0.35rem 0.7rem',
                      borderRadius: '6px',
                      border: '1px solid #cbd5e1',
                      background: '#ffffff',
                      fontSize: '0.78rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    <Camera size={14} />
                    <span>{cameraActive ? 'Stop Camera' : 'Open Camera'}</span>
                  </button>
                </div>

                {cameraActive && (
                  <video
                    ref={videoRef}
                    muted
                    playsInline
                    style={{ width: '100%', maxHeight: '190px', borderRadius: '8px', background: '#0f172a', objectFit: 'cover' }}
                  />
                )}
                {cameraStatus && (
                  <div style={{ fontSize: '0.76rem', color: '#64748b', marginTop: '0.3rem' }}>
                    {cameraStatus}
                  </div>
                )}
              </div>

              <div>
                <label htmlFor="qr-token-input" style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                  Scanned / Pasted Hospital QR Token
                </label>
                <textarea
                  id="qr-token-input"
                  rows={3}
                  value={qrTokenInput}
                  onChange={(e) => setQrTokenInput(e.target.value)}
                  placeholder="Paste the hospital attendance QR token here..."
                  style={{
                    width: '100%',
                    padding: '0.55rem 0.7rem',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.8rem',
                    fontFamily: 'monospace',
                    boxSizing: 'border-box',
                  }}
                />
              </div>

              <div>
                <label htmlFor="qr-notes-input" style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                  Notes (optional)
                </label>
                <input
                  id="qr-notes-input"
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g., OPD Morning Shift"
                  style={{
                    width: '100%',
                    padding: '0.5rem 0.7rem',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.84rem',
                    boxSizing: 'border-box',
                  }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem', marginTop: '0.25rem' }}>
                <button
                  type="button"
                  onClick={onClose}
                  style={{
                    padding: '0.5rem 0.9rem',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    background: '#ffffff',
                    color: '#334155',
                    fontSize: '0.85rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  style={{
                    padding: '0.5rem 1.1rem',
                    borderRadius: '8px',
                    border: 'none',
                    background: '#0891b2',
                    color: '#ffffff',
                    fontSize: '0.85rem',
                    fontWeight: 600,
                    cursor: loading ? 'not-allowed' : 'pointer',
                  }}
                >
                  {loading
                    ? 'Verifying...'
                    : action === 'check_out'
                      ? 'Verify & Check Out'
                      : 'Verify & Check In'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
