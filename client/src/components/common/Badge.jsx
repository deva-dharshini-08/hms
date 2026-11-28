import React from 'react';

/**
 * Standardized Healthcare Status Badge
 * 
 * @param {'success' | 'danger' | 'warning' | 'info' | 'primary' | 'purple' | 'neutral'} variant
 * @param {'sm' | 'md'} size
 * @param {boolean} dot - Shows colored indicator dot
 * @param {boolean} pulse - Adds pulsing effect for live active states
 * @param {string} status - Automatically resolves variant if variant is omitted
 */
export default function Badge({
  children,
  variant,
  status,
  size = 'md',
  dot = false,
  pulse = false,
  icon: Icon,
  className = '',
  style = {},
  ...rest
}) {
  // Automatic semantic resolution based on status string if variant not explicitly provided
  let computedVariant = variant || 'neutral';
  if (!variant && status) {
    const s = String(status).toLowerCase().replace(/\s+/g, '_');
    if (['available', 'completed', 'active', 'passed', 'ready', 'vacant', 'success'].includes(s)) {
      computedVariant = 'success';
    } else if (['occupied', 'cancelled', 'failed', 'danger', 'emergency', 'out_of_service'].includes(s)) {
      computedVariant = 'danger';
    } else if (['maintenance', 'urgent', 'warning', 'incomplete', 'issues_flagged'].includes(s)) {
      computedVariant = 'warning';
    } else if (['cleaning', 'reserved', 'info', 'scheduled'].includes(s)) {
      computedVariant = 'info';
    } else if (['pre_op_ready', 'in_progress', 'primary'].includes(s)) {
      computedVariant = 'primary';
    } else if (['pacu_recovery', 'pending_inspection', 'pending'].includes(s)) {
      computedVariant = 'purple';
    }
  }

  const classes = [
    'hms-badge',
    `hms-badge--${computedVariant}`,
    size === 'sm' ? 'hms-badge--sm' : '',
    className
  ].filter(Boolean).join(' ');

  const label = children || (status ? String(status).replace(/_/g, ' ') : '');

  return (
    <span className={classes} style={style} {...rest}>
      {dot && (
        <span
          className="hms-badge-dot"
          style={pulse ? { animation: 'pulse 1.5s cubic-bezier(0.4, 0, 0.6, 1) infinite' } : {}}
        />
      )}
      {Icon && <Icon style={{ width: size === 'sm' ? 12 : 14, height: size === 'sm' ? 12 : 14 }} />}
      <span>{label}</span>
    </span>
  );
}

