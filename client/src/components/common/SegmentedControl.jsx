import React from 'react';

/**
 * Standardized Segmented Control / View Mode Switcher
 * 
 * Replaces unstyled button rows for view switching.
 */
export default function SegmentedControl({
  options = [],
  value,
  onChange,
  className = '',
  style = {},
}) {
  return (
    <div className={`hms-segmented-control ${className}`} style={style} role="tablist">
      {options.map((opt) => {
        const optVal = typeof opt === 'object' ? opt.value : opt;
        const optLabel = typeof opt === 'object' ? opt.label : opt;
        const Icon = typeof opt === 'object' ? opt.icon : null;
        const isActive = value === optVal;

        return (
          <button
            key={optVal}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(optVal)}
            className={`hms-segment-btn ${isActive ? 'hms-segment-btn--active' : ''}`}
          >
            {Icon && <Icon style={{ width: 14, height: 14 }} />}
            <span>{optLabel}</span>
          </button>
        );
      })}
    </div>
  );
}

