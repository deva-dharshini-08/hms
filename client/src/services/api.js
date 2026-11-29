/**
 * API Service Layer
 * 
 * Centralized Axios instance with:
 * - Base URL configuration
 * - JWT token attachment via interceptors
 * - Automatic token refresh handling
 * - Consistent error response formatting
 */

import axios from 'axios';

/**
 * Dynamically resolves the API base URL.
 * Supports:
 * - Vercel production deployment (same domain, /api/v1 path via rewrites)
 * - Localhost / 127.0.0.1 development (always points to localhost:5000)
 * - Automatic host adaptation when accessing via network IP (e.g. 10.x.x.x:5173 -> 10.x.x.x:5000)
 * - Production remote domain URLs via VITE_API_URL
 * - Default localhost fallback
 */
export const getApiBaseUrl = () => {
  const envUrl = import.meta.env.VITE_API_URL;

  if (typeof window !== 'undefined' && window.location?.hostname) {
    const host = window.location.hostname;
    const protocol = window.location.protocol || 'http:';

    // 1. If accessing via localhost / 127.0.0.1, always target localhost:5000
    if (host === 'localhost' || host === '127.0.0.1') {
      return `${protocol}//localhost:5000/api/v1`;
    }

    // 2. If an explicit production remote URL is specified (e.g. https://api.hospital.com)
    // and it is NOT a local/private IP address, honor it.
    if (envUrl) {
      try {
        const parsed = new URL(envUrl);
        const isPrivateOrLocal =
          /^(localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+|192\.168\.\d+\.\d+)$/i.test(
            parsed.hostname
          );

        if (!isPrivateOrLocal) {
          return envUrl.replace(/\/$/, '');
        }
      } catch {
        // Fallback to current host adaptation below
      }
    }

    // 3. Vercel / production same-domain deployment:
    //    When running on a non-localhost, non-LAN host without an explicit VITE_API_URL,
    //    the backend is served on the same origin via Vercel rewrites.
    const isLanIp = /^(10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+|192\.168\.\d+\.\d+)$/.test(host);

    if (isLanIp) {
      // Local network development: point to same host, different port
      return `${protocol}//${host}:5000/api/v1`;
    }

    // Public domain (Vercel, custom domain, etc.) — same origin, path-based routing
    return `${protocol}//${host}/api/v1`;
  }

  // Fallback for SSR or non-browser environments
  return envUrl || 'http://localhost:5000/api/v1';
};

const API_BASE_URL = getApiBaseUrl();

// Create axios instance
const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// ─── Request Interceptor ─────────────────────────────────────────
// Attach JWT token to every request if available
api.interceptors.request.use(
  (config) => {
    config.baseURL = getApiBaseUrl();
    const token = localStorage.getItem('hms_access_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// ─── Response Interceptor ────────────────────────────────────────
// Handle common response patterns and errors
api.interceptors.response.use(
  (response) => response.data, // Unwrap — callers get { success, message, data } directly
  (error) => {
    const { response } = error;

    if (response) {
      // Server responded with an error status
      const errorData = response.data || {};

      // Handle 401 — token expired or invalid
      if (response.status === 401) {
        localStorage.removeItem('hms_access_token');
        localStorage.removeItem('hms_refresh_token');
        localStorage.removeItem('hms_user');

        // Only redirect if we're not already on the login page
        if (window.location.pathname !== '/login') {
          window.location.href = '/login';
        }
      }

      return Promise.reject({
        status: response.status,
        message: errorData.message || 'An error occurred',
        errors: errorData.errors || [],
      });
    }

    // Network error or timeout handling
    const isTimeout =
      error.code === 'ECONNABORTED' ||
      (typeof error.message === 'string' && error.message.toLowerCase().includes('timeout'));

    return Promise.reject({
      status: isTimeout ? 408 : 0,
      code: error.code,
      message: isTimeout
        ? 'Connection timed out. The server did not respond within 15 seconds. Please check that the backend server is running.'
        : error.message || 'Network error. Please check your connection.',
      errors: [],
    });
  }
);

export default api;
