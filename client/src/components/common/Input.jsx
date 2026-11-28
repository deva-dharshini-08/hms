import React from 'react';

/**
 * Standardized HMS Text & Form Input
 */
export default function Input({
  label,
  error,
  helperText,
  prefixIcon: PrefixIcon,
  suffixIcon: SuffixIcon,
  className = '',
  id,
  type = 'text',
  value,
  onChange,
  placeholder,
  disabled = false,
  required = false,
  ...rest
}) {
  const inputId = id || (label ? `input-${label.toLowerCase().replace(/\s+/g, '-')}` : undefined);

  return (
    <div className={`hms-input-wrap ${className}`}>
      {label && (
        <label htmlFor={inputId} className="hms-input-label">
          <span>{label}</span>
          {required && <span style={{ color: '#ef4444' }}>*</span>}
        </label>
      )}

      <div className="hms-input-container">
        {PrefixIcon && (
          <span className="hms-input-icon-prefix">
            <PrefixIcon style={{ width: 16, height: 16 }} />
          </span>
        )}

        <input
          id={inputId}
          type={type}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          disabled={disabled}
          required={required}
          className={`hms-input ${PrefixIcon ? 'hms-input--has-prefix' : ''} ${SuffixIcon ? 'hms-input--has-suffix' : ''} ${error ? 'hms-input--error' : ''}`}
          {...rest}
        />

        {SuffixIcon && (
          <span className="hms-input-icon-suffix">
            <SuffixIcon style={{ width: 16, height: 16 }} />
          </span>
        )}
      </div>

      {error ? (
        <span style={{ fontSize: '0.72rem', color: '#ef4444', fontWeight: 500 }}>{error}</span>
      ) : helperText ? (
        <span style={{ fontSize: '0.72rem', color: '#64748b' }}>{helperText}</span>
      ) : null}
    </div>
  );
}

