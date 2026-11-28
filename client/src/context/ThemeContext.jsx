/**
 * Theme Context & Provider
 * 
 * Enforces standardized Medical Light Mode ('light') across the entire HMS application:
 * - Always loads and renders in Light Mode
 * - Purges obsolete 'dark' or 'system' values from localStorage ('hms_theme')
 * - Immediately sets document data-theme="light" and removes any 'dark' class
 * - Provides stable API for any components consuming useTheme()
 */

import { createContext, useEffect, useCallback } from 'react';
import { settingsService } from '../services/settings.service';

const ThemeContext = createContext(null);

export function ThemeProvider({ children }) {
  // Always enforce 'light' theme
  const theme = 'light';
  const effectiveTheme = 'light';

  const applyThemeToDOM = () => {
    if (typeof document === 'undefined') return;
    document.documentElement.setAttribute('data-theme', 'light');
    document.documentElement.classList.remove('dark');
  };

  // Enforce light theme on DOM and clean up localStorage on mount
  useEffect(() => {
    applyThemeToDOM();
    try {
      localStorage.setItem('hms_theme', 'light');
    } catch {
      // ignore
    }
  }, []);

  // Safe setTheme stub for backward compatibility — enforces 'light'
  const setTheme = useCallback((newTheme) => {
    applyThemeToDOM();
    try {
      localStorage.setItem('hms_theme', 'light');
    } catch {
      // ignore
    }
    // If backend token is present, ensure preference is stored as 'light'
    const token = localStorage.getItem('hms_access_token');
    if (token && newTheme !== 'light') {
      settingsService.updatePreferences({ theme: 'light' }).catch(() => {
        // Silently ignore background sync
      });
    }
  }, []);

  const value = {
    theme,
    effectiveTheme,
    isDark: false,
    setTheme,
  };

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export default ThemeContext;
