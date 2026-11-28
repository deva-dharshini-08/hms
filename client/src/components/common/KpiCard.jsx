import React from 'react';

/**
 * Standardized Healthcare Summary KPI Metric Card
 */
export function KpiCard({
  title,
  value,
  subtext,
  subtitle,
  icon: Icon,
  iconColor,
  valueColor,
  active = false,
  onClick,
  className = '',
  style = {},
}) {
  const isInteractive = typeof onClick === 'function';
  const displaySub = subtext || subtitle;

  return (
    <div
      onClick={onClick}
      className={`hms-kpi-card ${isInteractive ? 'hms-kpi-card--interactive' : ''} ${active ? 'hms-kpi-card--active' : ''} ${className}`}
      style={style}
      role={isInteractive ? 'button' : undefined}
      tabIndex={isInteractive ? 0 : undefined}
    >
      <div className="hms-kpi-header">
        <span className="hms-kpi-title">{title}</span>
        {Icon && (
          <span className="hms-kpi-icon" style={{ color: iconColor || '#0891b2' }}>
            <Icon style={{ width: 16, height: 16 }} />
          </span>
        )}
      </div>

      <div className="hms-kpi-value" style={{ color: valueColor || 'inherit' }}>
        {value ?? 0}
      </div>

      {displaySub && <div className="hms-kpi-sub">{displaySub}</div>}
    </div>
  );
}

/**
 * Responsive Grid for KPI Cards
 */
export function KpiGrid({ children, columns, className = '', style = {} }) {
  // If columns is a number, we only use it if specifically requested, but default CSS handles auto-fit
  const gridStyle = {
    ...style,
    ...(columns && typeof columns === 'string' ? { gridTemplateColumns: columns } : {})
  };

  return (
    <div className={`hms-kpi-grid ${className}`} style={gridStyle}>
      {children}
    </div>
  );
}

