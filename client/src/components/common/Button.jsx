import React from 'react';

/**
 * Standardized HMS Action Button
 * 
 * @param {'primary' | 'secondary' | 'outline' | 'danger' | 'ghost' | 'icon'} variant
 * @param {'sm' | 'md' | 'lg'} size
 * @param {React.ReactNode} icon - Optional Lucide icon component
 * @param {'left' | 'right'} iconPosition
 * @param {boolean} loading - Displays inline spinner
 */
export default function Button({
  children,
  variant = 'secondary',
  size = 'md',
  icon: Icon,
  iconPosition = 'left',
  loading = false,
  disabled = false,
  className = '',
  type = 'button',
  onClick,
  title,
  ariaLabel,
  style = {},
  ...rest
}) {
  const isIconOnly = !children && !!Icon;
  const classes = [
    'hms-btn',
    `hms-btn--${variant}`,
    `hms-btn--${size}`,
    isIconOnly ? 'hms-btn--icon-only' : '',
    loading ? 'hms-btn--loading' : '',
    disabled || loading ? 'hms-btn--disabled' : '',
    className
  ].filter(Boolean).join(' ');

  return (
    <button
      type={type}
      className={classes}
      disabled={disabled || loading}
      onClick={onClick}
      title={title}
      aria-label={ariaLabel || title}
      style={style}
      {...rest}
    >
      {loading ? (
        <span className="hms-spinner" style={{ width: 14, height: 14, borderWidth: 2 }} />
      ) : Icon && iconPosition === 'left' ? (
        <Icon style={{ width: size === 'sm' ? 14 : 16, height: size === 'sm' ? 14 : 16, flexShrink: 0 }} />
      ) : null}

      {children && <span>{children}</span>}

      {!loading && Icon && iconPosition === 'right' && (
        <Icon style={{ width: size === 'sm' ? 14 : 16, height: size === 'sm' ? 14 : 16, flexShrink: 0 }} />
      )}
    </button>
  );
}

