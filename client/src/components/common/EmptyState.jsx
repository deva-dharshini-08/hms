import React from 'react';
import { Inbox } from 'lucide-react';

/**
 * Standardized Empty State Display
 */
export function EmptyState({
  icon: Icon = Inbox,
  title = 'No records found',
  description = 'There are no items matching your criteria at this time.',
  action,
  className = '',
  style = {},
}) {
  return (
    <div className={`hms-empty-state ${className}`} style={style}>
      <div className="hms-empty-icon">
        <Icon style={{ width: 24, height: 24 }} />
      </div>
      <h3 className="hms-empty-title">{title}</h3>
      {description && <p className="hms-empty-desc">{description}</p>}
      {action && <div style={{ marginTop: '0.75rem' }}>{action}</div>}
    </div>
  );
}

/**
 * Standardized Loading State Display
 */
export function LoadingState({
  message = 'Loading data...',
  className = '',
  style = {},
}) {
  return (
    <div className={`hms-loading-state ${className}`} style={style}>
      <div className="hms-spinner" />
      <span>{message}</span>
    </div>
  );
}

