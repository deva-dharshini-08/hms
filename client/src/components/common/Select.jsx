import React from 'react';
import { ChevronDown } from 'lucide-react';

/**
 * Standardized Healthcare Select Dropdown
 * 
 * Replaces unstyled browser-default <select> elements.
 */
export default function Select({
  options = [],
  value,
  onChange,
  placeholder,
  label,
  className = '',
  disabled = false,
  style = {},
  selectStyle = {},
  ...rest
}) {
  return (
    <div className={`hms-input-wrap ${className}`} style={style}>
      {label && <label className="hms-input-label">{label}</label>}

      <div className="hms-select-container">
        <select
          value={value}
          onChange={onChange}
          disabled={disabled}
          className="hms-select"
          style={selectStyle}
          {...rest}
        >
          {placeholder && <option value="all">{placeholder}</option>}
          {options.map((opt) => {
            const val = typeof opt === 'object' ? opt.value : opt;
            const lbl = typeof opt === 'object' ? opt.label : opt;
            return (
              <option key={val} value={val}>
                {lbl}
              </option>
            );
          })}
        </select>

        <span className="hms-select-arrow">
          <ChevronDown style={{ width: 15, height: 15 }} />
        </span>
      </div>
    </div>
  );
}

