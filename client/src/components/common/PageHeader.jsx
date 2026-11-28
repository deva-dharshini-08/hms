import React from 'react';

/**
 * Standardized Healthcare Page Header
 * 
 * Provides uniform title, subtitle, live badge, and aligned right-hand action toolbar.
 */
export default function PageHeader({
  title,
  subtitle,
  badge,
  actions,
  className = '',
  style = {},
}) {
  return (
    <div className={`hms-page-header ${className}`} style={style}>
      <div className="hms-page-header-left">
        <div className="hms-page-header-title-row">
          <h1 className="hms-page-title">{title}</h1>
          {badge}
        </div>
        {subtitle && <p className="hms-page-subtitle">{subtitle}</p>}
      </div>

      {actions && (
        <div className="hms-page-header-toolbar">
          {actions}
        </div>
      )}
    </div>
  );
}

