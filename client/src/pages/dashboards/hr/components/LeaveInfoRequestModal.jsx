/**
 * LeaveInfoRequestModal Component
 * 
 * Manages the "Information Requested" workflow:
 * - Reviewers can request additional information or documentation
 * - Employees can respond to clarification requests
 */

import { useState } from 'react';
import { X, HelpCircle, MessageSquare, AlertCircle, CheckCircle2 } from 'lucide-react';
import { hrService } from '../../../../services/hr.service';

export default function LeaveInfoRequestModal({
  isOpen,
  onClose,
  leave,
  mode = 'request', // 'request' or 'respond'
  onSuccess,
}) {
  const [inputText, setInputText] = useState('');
  const [attachmentUrl, setAttachmentUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  if (!isOpen || !leave) return null;

  const staff = leave.employee || leave.doctor || {};
  const isRequestMode = mode === 'request';

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!inputText.trim()) {
      setErrorMsg(isRequestMode ? 'Information request prompt is required.' : 'Response text is required.');
      return;
    }

    setSubmitting(true);
    setErrorMsg('');
    try {
      if (isRequestMode) {
        await hrService.requestAdditionalInfo(leave._id || leave.id, { prompt: inputText.trim() });
      } else {
        await hrService.respondAdditionalInfo(leave._id || leave.id, {
          response: inputText.trim(),
          attachmentUrl: attachmentUrl.trim() || undefined,
        });
      }

      if (onSuccess) onSuccess();
      onClose();
    } catch (err) {
      setErrorMsg(err?.response?.data?.message || err.message || 'Operation failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(15, 23, 42, 0.65)',
        backdropFilter: 'blur(3px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 10000,
        padding: '1rem',
      }}
    >
      <div
        style={{
          background: '#ffffff',
          borderRadius: '16px',
          width: '100%',
          maxWidth: '520px',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
          overflow: 'hidden',
          animation: 'fadeIn 0.2s ease-out',
        }}
      >
        <div
          style={{
            padding: '1.25rem 1.5rem',
            borderBottom: '1px solid #f0abfc',
            background: '#fdf4ff',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', color: '#9333ea' }}>
            {isRequestMode ? <HelpCircle size={22} /> : <MessageSquare size={22} />}
            <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700 }}>
              {isRequestMode ? 'Request Additional Information' : 'Respond to HR Inquiry'}
            </h3>
          </div>
          <button
            onClick={onClose}
            style={{
              border: 'none',
              background: 'transparent',
              cursor: 'pointer',
              color: '#86198f',
              padding: '0.35rem',
              display: 'flex',
              alignItems: 'center',
            }}
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          {errorMsg && (
            <div
              style={{
                padding: '0.75rem',
                borderRadius: '8px',
                background: '#fef2f2',
                border: '1px solid #fecaca',
                color: '#b91c1c',
                fontSize: '0.85rem',
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
              }}
            >
              <AlertCircle size={16} />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Context Banner */}
          <div style={{ background: '#f8fafc', padding: '0.85rem 1rem', borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '0.85rem' }}>
            <div>
              Staff: <strong>{staff.firstName} {staff.lastName}</strong> • Request ID: <strong>{leave.leaveId}</strong>
            </div>
            <div style={{ marginTop: '0.25rem', color: '#64748b' }}>
              {leave.leaveType} ({leave.daysCount} days) • {new Date(leave.startDate).toLocaleDateString()} to {new Date(leave.endDate).toLocaleDateString()}
            </div>
          </div>

          {!isRequestMode && leave.additionalInfo?.requestPrompt && (
            <div style={{ padding: '0.85rem 1rem', background: '#fdf4ff', border: '1px solid #f0abfc', borderRadius: '8px', fontSize: '0.85rem', color: '#581c87' }}>
              <strong>HR Question:</strong>
              <div style={{ marginTop: '0.25rem', fontStyle: 'italic' }}>
                "{leave.additionalInfo.requestPrompt}"
              </div>
            </div>
          )}

          <div>
            <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
              {isRequestMode ? 'Information / Documentation Needed *' : 'Your Detailed Response *'}
            </label>
            <textarea
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder={
                isRequestMode
                  ? 'e.g., Please attach a medical fitness certificate from the treating physician or conference brochure...'
                  : 'Specify details or clarify context requested by HR...'
              }
              rows={4}
              style={{
                width: '100%',
                padding: '0.6rem 0.85rem',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                fontSize: '0.88rem',
                boxSizing: 'border-box',
              }}
              required
            />
          </div>

          {!isRequestMode && (
            <div>
              <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#475569', marginBottom: '0.35rem' }}>
                Document Attachment Link (Optional)
              </label>
              <input
                type="text"
                value={attachmentUrl}
                onChange={(e) => setAttachmentUrl(e.target.value)}
                placeholder="https://storage.hospital.org/leaves/clarification_doc.pdf"
                style={{
                  width: '100%',
                  padding: '0.5rem 0.85rem',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  fontSize: '0.85rem',
                }}
              />
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', paddingTop: '0.5rem' }}>
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              style={{
                padding: '0.55rem 1.15rem',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                background: '#ffffff',
                color: '#475569',
                fontSize: '0.85rem',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              style={{
                padding: '0.55rem 1.25rem',
                borderRadius: '8px',
                border: 'none',
                background: '#9333ea',
                color: '#ffffff',
                fontSize: '0.85rem',
                fontWeight: 600,
                cursor: submitting ? 'not-allowed' : 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
              }}
            >
              <CheckCircle2 size={15} />
              <span>{submitting ? 'Submitting...' : isRequestMode ? 'Send Request' : 'Submit Response'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

