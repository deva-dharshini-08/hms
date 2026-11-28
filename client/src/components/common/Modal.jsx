import React, { useEffect } from 'react';
import { X } from 'lucide-react';

/**
 * Standardized Accessible Healthcare Modal
 */
export default function Modal({
  isOpen,
  onClose,
  title,
  subtitle,
  children,
  footer,
  size = 'md', // 'sm' | 'md' | 'lg'
  className = '',
}) {
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isOpen) onClose();
    };
    if (isOpen) {
      document.body.style.overflow = 'hidden';
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div className="hms-modal-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div
        className={`hms-modal-dialog hms-modal-dialog--${size} ${className}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="hms-modal-header">
          <div>
            <h2 className="hms-modal-title">{title}</h2>
            {subtitle && <p className="hms-modal-subtitle">{subtitle}</p>}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="hms-modal-close-btn"
            title="Close dialog"
            aria-label="Close"
          >
            <X style={{ width: 18, height: 18 }} />
          </button>
        </div>

        <div className="hms-modal-body">{children}</div>

        {footer && <div className="hms-modal-footer">{footer}</div>}
      </div>
    </div>
  );
}

