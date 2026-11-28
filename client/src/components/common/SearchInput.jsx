import React from 'react';
import { Search, X } from 'lucide-react';

/**
 * Standardized Healthcare Search Input
 */
export default function SearchInput({
  value,
  onChange,
  onClear,
  placeholder = 'Search...',
  className = '',
  style = {},
  disabled = false,
  ...rest
}) {
  const handleClear = () => {
    if (onClear) onClear();
    else if (onChange) onChange({ target: { value: '' } });
  };

  return (
    <div className={`hms-search-input-wrap ${className}`} style={style}>
      <span className="hms-input-icon-prefix">
        <Search style={{ width: 16, height: 16 }} />
      </span>

      <input
        type="text"
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        disabled={disabled}
        className="hms-input hms-input--has-prefix"
        {...rest}
      />

      {value && (
        <button
          type="button"
          onClick={handleClear}
          className="hms-search-clear-btn"
          title="Clear search"
          aria-label="Clear search"
        >
          <X style={{ width: 14, height: 14 }} />
        </button>
      )}
    </div>
  );
}

